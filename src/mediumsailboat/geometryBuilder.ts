import * as THREE from 'three';
import {
  MEDIUM_SAILBOAT_PALETTE,
  type MediumSailboatMeshStats,
  type MediumSailboatPartId,
} from './types';

export interface MediumSailboatExplodable {
  partId: MediumSailboatPartId;
  object: THREE.Object3D;
  restPos: THREE.Vector3;
  explodeDelta: THREE.Vector3;
  guideLine?: THREE.Line;
}

export interface MediumSailboatPivots {
  boomAssembly: THREE.Group;
  jibPivot: THREE.Group;
  forestayAxis: THREE.Vector3;
  mainSailMesh: THREE.Mesh;
  jibSailMesh: THREE.Mesh;
  rudderAssembly: THREE.Group;
  propeller: THREE.Group;
  steeringWheel: THREE.Group;
  riggingLevers: THREE.Group;
  winchDrums: THREE.Group[];
  slidingHatch: THREE.Group;
  cabinRoofRoot: THREE.Group;
  travelerCar: THREE.Group;
  boomSheetEye: THREE.Object3D;
  travelerSheetEye: THREE.Object3D;
  mainsheetLines: THREE.Mesh[];
  windPennant: THREE.Mesh;
  bowLanternMat: THREE.MeshStandardMaterial;
  mapGlowMat: THREE.MeshStandardMaterial;
  compassMat: THREE.MeshStandardMaterial;
}

export interface MediumSailboatRig {
  root: THREE.Group;
  exportRoot: THREE.Group;
  rigExportRoot: THREE.Group;
  cabinExportRoot: THREE.Group;
  guideGroup: THREE.Group;
  pivots: MediumSailboatPivots;
  explodables: MediumSailboatExplodable[];
  partMaterials: Record<MediumSailboatPartId, THREE.Material[]>;
  edgeMeshes: THREE.LineSegments[];
  stats: MediumSailboatMeshStats;
  dispose: () => void;
}

interface HullSection {
  x: number;
  keelY: number;
  wlY: number;
  navyTopY: number;
  whiteTopY: number;
  sheerY: number;
  keelZ: number;
  wlZ: number;
  midZ: number;
  sheerZ: number;
}

/**
 * Station table along X (-X = Swept Cruiser Bow, +X = Transom Stern).
 * Generous beam (2.96 units max) accommodates forward bunk beds, chart desk,
 * saloon settees, map table, and a 6-player recessed aft cockpit.
 */
const HULL_SECTIONS: HullSection[] = [
  { x: -4.35, keelY: 0.42, wlY: 0.54, navyTopY: 0.68, whiteTopY: 1.06, sheerY: 1.44, keelZ: 0.03, wlZ: 0.06, midZ: 0.10, sheerZ: 0.14 },
  { x: -3.75, keelY: 0.12, wlY: 0.45, navyTopY: 0.59, whiteTopY: 0.98, sheerY: 1.36, keelZ: 0.16, wlZ: 0.52, midZ: 0.72, sheerZ: 0.84 },
  { x: -2.90, keelY: 0.02, wlY: 0.44, navyTopY: 0.58, whiteTopY: 0.95, sheerY: 1.29, keelZ: 0.36, wlZ: 0.96, midZ: 1.15, sheerZ: 1.26 },
  { x: -1.80, keelY: 0.00, wlY: 0.44, navyTopY: 0.58, whiteTopY: 0.92, sheerY: 1.23, keelZ: 0.58, wlZ: 1.24, midZ: 1.38, sheerZ: 1.45 },
  { x: -0.50, keelY: 0.00, wlY: 0.44, navyTopY: 0.58, whiteTopY: 0.90, sheerY: 1.19, keelZ: 0.68, wlZ: 1.32, midZ: 1.44, sheerZ: 1.48 },
  { x: 0.85,  keelY: 0.00, wlY: 0.44, navyTopY: 0.58, whiteTopY: 0.90, sheerY: 1.18, keelZ: 0.66, wlZ: 1.30, midZ: 1.42, sheerZ: 1.45 },
  { x: 2.05,  keelY: 0.04, wlY: 0.45, navyTopY: 0.59, whiteTopY: 0.92, sheerY: 1.20, keelZ: 0.58, wlZ: 1.22, midZ: 1.33, sheerZ: 1.36 },
  { x: 3.10,  keelY: 0.12, wlY: 0.46, navyTopY: 0.60, whiteTopY: 0.95, sheerY: 1.24, keelZ: 0.48, wlZ: 1.08, midZ: 1.18, sheerZ: 1.22 },
  { x: 3.85,  keelY: 0.24, wlY: 0.48, navyTopY: 0.62, whiteTopY: 0.98, sheerY: 1.28, keelZ: 0.40, wlZ: 0.94, midZ: 1.04, sheerZ: 1.08 },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function sampleHullSection(x: number): HullSection {
  if (x <= HULL_SECTIONS[0].x) return HULL_SECTIONS[0];
  const last = HULL_SECTIONS[HULL_SECTIONS.length - 1];
  if (x >= last.x) return last;

  for (let i = 0; i < HULL_SECTIONS.length - 1; i++) {
    const a = HULL_SECTIONS[i];
    const b = HULL_SECTIONS[i + 1];
    if (x >= a.x && x <= b.x) {
      const t = (x - a.x) / (b.x - a.x);
      return {
        x,
        keelY: lerp(a.keelY, b.keelY, t),
        wlY: lerp(a.wlY, b.wlY, t),
        navyTopY: lerp(a.navyTopY, b.navyTopY, t),
        whiteTopY: lerp(a.whiteTopY, b.whiteTopY, t),
        sheerY: lerp(a.sheerY, b.sheerY, t),
        keelZ: lerp(a.keelZ, b.keelZ, t),
        wlZ: lerp(a.wlZ, b.wlZ, t),
        midZ: lerp(a.midZ, b.midZ, t),
        sheerZ: lerp(a.sheerZ, b.sheerZ, t),
      };
    }
  }
  return last;
}

function hullOuterHalfWidthAt(x: number, y: number): number {
  const s = sampleHullSection(x);
  if (y <= s.wlY) {
    const t = THREE.MathUtils.clamp((y - s.keelY) / Math.max(0.01, s.wlY - s.keelY), 0, 1);
    return lerp(s.keelZ, s.wlZ, t);
  }
  if (y <= s.whiteTopY) {
    const t = THREE.MathUtils.clamp((y - s.wlY) / Math.max(0.01, s.whiteTopY - s.wlY), 0, 1);
    return lerp(s.wlZ, s.midZ, t);
  }
  const t = THREE.MathUtils.clamp((y - s.whiteTopY) / Math.max(0.01, s.sheerY - s.whiteTopY), 0, 1);
  return lerp(s.midZ, s.sheerZ, t);
}

/**
 * Watertight lofted solid section with mathematically outward normals on walls AND end caps.
 */
function createLoftedSectionGeometry(
  profileRings: THREE.Vector3[][],
  reverseWinding = false
): THREE.BufferGeometry {
  const numRings = profileRings.length;
  const ringLen = profileRings[0].length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Duplicate seam column (j = ringLen) so UV wrap never stretches wood texture backwards across the closing face
  const stride = ringLen + 1;
  for (let i = 0; i < numRings; i++) {
    let perim = 0;
    for (let j = 0; j <= ringLen; j++) {
      const p = profileRings[i][j % ringLen];
      if (j > 0) {
        const prev = profileRings[i][(j - 1) % ringLen];
        perim += p.distanceTo(prev);
      }
      positions.push(p.x, p.y, p.z);
      uvs.push(p.x * 0.28, perim * 0.45);
    }
  }

  for (let i = 0; i < numRings - 1; i++) {
    for (let j = 0; j < ringLen; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      if (reverseWinding) {
        indices.push(a, c, b, a, d, c);
      } else {
        indices.push(a, b, c, a, c, d);
      }
    }
  }

  const capRing = (ringIdx: number, flip: boolean) => {
    const startIdx = positions.length / 3;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let j = 0; j < ringLen; j++) {
      const p = profileRings[ringIdx][j];
      cx += p.x;
      cy += p.y;
      cz += p.z;
    }
    cx /= ringLen;
    cy /= ringLen;
    cz /= ringLen;
    positions.push(cx, cy, cz);
    uvs.push(cz * 0.45, cy * 0.45);

    for (let j = 0; j < ringLen; j++) {
      const p = profileRings[ringIdx][j];
      positions.push(p.x, p.y, p.z);
      uvs.push(p.z * 0.45, p.y * 0.45);
    }
    for (let j = 0; j < ringLen; j++) {
      const jNext = (j + 1) % ringLen;
      if (flip) {
        indices.push(startIdx, startIdx + 1 + jNext, startIdx + 1 + j);
      } else {
        indices.push(startIdx, startIdx + 1 + j, startIdx + 1 + jNext);
      }
    }
  };

  capRing(0, reverseWinding);
  capRing(numRings - 1, !reverseWinding);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Smoothly curved billowing triangular sail geometry */
function createBillowingSailGeometry(
  vTack: THREE.Vector3,
  vClew: THREE.Vector3,
  vHead: THREE.Vector3,
  billowDepth: number,
  segsU = 8,
  segsV = 10
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segsV; iv++) {
    const v = iv / segsV; // 0 = foot (tack->clew), 1 = head
    const left = new THREE.Vector3().lerpVectors(vTack, vHead, v);
    const right = new THREE.Vector3().lerpVectors(vClew, vHead, v);

    for (let iu = 0; iu <= segsU; iu++) {
      const u = iu / segsU; // 0 = luff, 1 = leech
      const pt = new THREE.Vector3().lerpVectors(left, right, u);
      const belly = Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * (1 - v * 0.25);
      pt.z += billowDepth * belly;
      positions.push(pt.x, pt.y, pt.z);
      uvs.push(u, v);
    }
  }

  const stride = segsU + 1;
  for (let iv = 0; iv < segsV; iv++) {
    for (let iu = 0; iu < segsU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu + 1;
      const d = (iv + 1) * stride + iu;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Procedural varnished oak hull planking texture */
function createWoodPlankTexture(
  baseHex: string,
  seamHex: string,
  highlightHex: string,
  maxAnisotropy: number,
  repeatX = 3.0,
  repeatY = 1.0,
  plankRows = 5
): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  const rowH = h / plankRows;
  for (let r = 0; r < plankRows; r++) {
    const y0 = r * rowH;
    // Slight per-plank tone variation
    ctx.fillStyle = r % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(25,14,4,0.05)';
    ctx.fillRect(0, y0, w, rowH);

    // Subtle wood grain streaks
    ctx.fillStyle = highlightHex;
    for (let g = 0; g < 6; g++) {
      const gx = ((r * 89 + g * 97) % (w - 60));
      const gy = y0 + 5 + ((g * 13) % Math.max(8, rowH - 10));
      ctx.globalAlpha = 0.08;
      ctx.fillRect(gx, gy, 72 + (g % 3) * 28, 3);
    }
    ctx.globalAlpha = 1;

    // Horizontal plank seam
    ctx.strokeStyle = seamHex;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, y0 + 1);
    ctx.lineTo(w, y0 + 1);
    ctx.stroke();

    // Vertical butt joints + wooden treenail pegs
    const jointX = ((r * 173 + 96) % (w - 80)) + 40;
    ctx.beginPath();
    ctx.moveTo(jointX, y0);
    ctx.lineTo(jointX, y0 + rowH);
    ctx.stroke();

    ctx.fillStyle = seamHex;
    for (const dx of [-10, 10]) {
      ctx.beginPath();
      ctx.arc(jointX + dx, y0 + rowH * 0.35, 2.2, 0, Math.PI * 2);
      ctx.arc(jointX + dx, y0 + rowH * 0.68, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

/** Procedural crisp white sail canvas with horizontal panel stitching & reinforcement patches */
function createSailCanvasTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = MEDIUM_SAILBOAT_PALETTE.sailCanvas;
  ctx.fillRect(0, 0, size, size);

  // Subtle woven linen grain
  ctx.fillStyle = 'rgba(130, 118, 96, 0.05)';
  for (let y = 0; y < size; y += 8) {
    ctx.fillRect(0, y, size, 2);
  }

  // Horizontal sail cloth panel seams & batten pockets
  for (let y = 64; y < size; y += 64) {
    ctx.strokeStyle = 'rgba(150, 138, 116, 0.42)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, y + 2.5);
    ctx.lineTo(size, y + 2.5);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

/** Procedural nautical chart map texture for the Cabin Map Table & Chart Desk */
function createNauticalMapTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 192;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Warm parchment & sea tint
  ctx.fillStyle = '#EFE3C2';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#CBE0DF';
  ctx.fillRect(10, 10, w - 20, h - 20);

  // Chart border
  ctx.strokeStyle = '#6B5238';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  // Latitude / longitude grid
  ctx.strokeStyle = 'rgba(65, 95, 110, 0.25)';
  ctx.lineWidth = 1;
  for (let x = 42; x < w - 16; x += 34) {
    ctx.beginPath();
    ctx.moveTo(x, 10);
    ctx.lineTo(x, h - 10);
    ctx.stroke();
  }
  for (let y = 40; y < h - 16; y += 34) {
    ctx.beginPath();
    ctx.moveTo(10, y);
    ctx.lineTo(w - 10, y);
    ctx.stroke();
  }

  // Stylized islands
  ctx.fillStyle = '#C9B17C';
  ctx.strokeStyle = '#7A5E3B';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(72, 68, 30, 18, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(182, 126, 36, 22, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Dashed red navigation course route
  ctx.strokeStyle = '#C94438';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(86, 80);
  ctx.quadraticCurveTo(132, 74, 168, 114);
  ctx.stroke();
  ctx.setLineDash([]);

  // Compass rose in upper-right
  const rx = 204;
  const ry = 46;
  ctx.strokeStyle = '#384C5E';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(rx, ry, 16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(rx, ry - 20);
  ctx.lineTo(rx, ry + 20);
  ctx.moveTo(rx - 20, ry);
  ctx.lineTo(rx + 20, ry);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

/** Procedural Brass Binnacle Compass Dial texture */
function createCompassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.fillStyle = '#F6F1E2';
  ctx.beginPath();
  ctx.arc(c, c, 58, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#8F6A2B';
  ctx.lineWidth = 6;
  ctx.stroke();

  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r0 = i % 4 === 0 ? 34 : 42;
    ctx.strokeStyle = '#2B3A48';
    ctx.lineWidth = i % 4 === 0 ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
    ctx.lineTo(c + Math.cos(a) * 50, c + Math.sin(a) * 50);
    ctx.stroke();
  }

  // Red North arrow
  ctx.fillStyle = '#C94438';
  ctx.beginPath();
  ctx.moveTo(c, c - 36);
  ctx.lineTo(c + 7, c);
  ctx.lineTo(c - 7, c);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#243447';
  ctx.beginPath();
  ctx.moveTo(c, c + 36);
  ctx.lineTo(c + 7, c);
  ctx.lineTo(c - 7, c);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

/** Procedural Roblox VehicleSeat backrest emblem texture */
function createSeatIconTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = MEDIUM_SAILBOAT_PALETTE.seatCharcoal;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#EBF0F5';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(46, 36);
  ctx.lineTo(46, 74);
  ctx.lineTo(80, 74);
  ctx.lineTo(86, 94);
  ctx.stroke();

  ctx.fillStyle = '#EBF0F5';
  ctx.beginPath();
  ctx.arc(46, 26, 7, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

/** Helper to orient a cylinder rod cleanly between two 3D points */
function createRodBetween(
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  radius: number,
  radialSegments = 6
): { geo: THREE.CylinderGeometry; pos: THREE.Vector3; quat: THREE.Quaternion } {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = Math.max(0.01, dir.length());
  const geo = new THREE.CylinderGeometry(radius, radius, len, radialSegments);
  const pos = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
  const quat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.normalize()
  );
  return { geo, pos, quat };
}

export function buildMediumSailboatRig(maxAnisotropy = 4): MediumSailboatRig {
  const root = new THREE.Group();
  root.name = 'MediumSailboatRoot';

  // Elevated so the Deep Fin Keel bottom (-1.14 local) rests cleanly above the studio floor at world y = +0.18!
  const exportRoot = new THREE.Group();
  exportRoot.name = 'MediumSailboatWatercraft';
  exportRoot.position.set(0, 1.32, 0);
  root.add(exportRoot);

  const guideGroup = new THREE.Group();
  guideGroup.name = 'MediumSailboatExplodeGuides';
  root.add(guideGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const edgeMeshes: THREE.LineSegments[] = [];
  const explodables: MediumSailboatExplodable[] = [];
  const partMaterials: Record<MediumSailboatPartId, THREE.Material[]> = {
    hull: [],
    cabin: [],
    interior: [],
    rig: [],
    cockpit: [],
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
    color: 0x2a1f16,
    transparent: true,
    opacity: 0.38,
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

  // Shared procedural textures (calibrated for world-space UVs so planking never stretches or shimmers)
  const hullOakTex = trackTex(
    createWoodPlankTexture(MEDIUM_SAILBOAT_PALETTE.hullOak, '#5B3D22', '#C59A6C', maxAnisotropy, 1.4, 1.0, 4)
  );
  const deckTeakTex = trackTex(
    createWoodPlankTexture(MEDIUM_SAILBOAT_PALETTE.deckTeak, '#745130', '#D7B080', maxAnisotropy, 1.5, 1.4, 6)
  );
  const cabinOakTex = trackTex(
    createWoodPlankTexture(MEDIUM_SAILBOAT_PALETTE.cabinOak, '#654427', '#CE9F6E', maxAnisotropy, 1.8, 1.0, 4)
  );
  const sailTex = trackTex(createSailCanvasTexture(maxAnisotropy));
  const mapTex = trackTex(createNauticalMapTexture(maxAnisotropy));
  const compassTex = trackTex(createCompassTexture(maxAnisotropy));
  const seatIconTex = trackTex(createSeatIconTexture(maxAnisotropy));

  const createPartMaterial = (
    partId: MediumSailboatPartId,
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
    mat: THREE.Material,
    partId: MediumSailboatPartId,
    name: string,
    edgeThreshold = 26,
    excludeFromExport = false
  ): THREE.Mesh => {
    trackGeo(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.castShadow = !excludeFromExport;
    mesh.receiveShadow = !excludeFromExport;
    mesh.userData = { partId, excludeFromExport };

    if (!excludeFromExport) {
      partCount += 1;
      const idx = geo.getIndex();
      if (idx) triangleCount += idx.count / 3;
      else if (geo.attributes.position) triangleCount += geo.attributes.position.count / 3;
    }

    if (edgeThreshold > 0) {
      const edgesGeo = trackGeo(new THREE.EdgesGeometry(geo, edgeThreshold));
      const lines = new THREE.LineSegments(edgesGeo, edgeLineMat);
      lines.userData = { isEdgeOverlay: true };
      mesh.add(lines);
      edgeMeshes.push(lines);
    }

    parent.add(mesh);
    return mesh;
  };

  const registerExplodable = (
    partId: MediumSailboatPartId,
    object: THREE.Object3D,
    delta: [number, number, number]
  ) => {
    const lineGeo = trackGeo(new THREE.BufferGeometry());
    lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    const guideLine = new THREE.Line(lineGeo, guideLineMat);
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
  // MODULE 1: REINFORCED HULL (NAVY TRIM), DEEP FIN KEEL, BOWSPRIT & RAILINGS
  // =========================================================================
  const hullGroup = new THREE.Group();
  hullGroup.name = 'ReinforcedNavyTrimHull';
  exportRoot.add(hullGroup);
  registerExplodable('hull', hullGroup, [0, -0.45, 0]);

  const hullOakMat = createPartMaterial('hull', {
    map: hullOakTex,
    roughness: 0.72,
    metalness: 0.06,
  });
  const hullDarkOakMat = createPartMaterial('hull', {
    color: MEDIUM_SAILBOAT_PALETTE.hullOakDark,
    roughness: 0.68,
    metalness: 0.08,
  });
  const hullWhiteMat = createPartMaterial('hull', {
    color: MEDIUM_SAILBOAT_PALETTE.hullWhite,
    roughness: 0.56,
    metalness: 0.06,
  });
  const hullNavyMat = createPartMaterial('hull', {
    color: MEDIUM_SAILBOAT_PALETTE.navyTrim,
    roughness: 0.52,
    metalness: 0.12,
  });
  const deckTeakMat = createPartMaterial('hull', {
    map: deckTeakTex,
    roughness: 0.74,
    metalness: 0.05,
  });
  const railSteelMat = createPartMaterial('hull', {
    color: MEDIUM_SAILBOAT_PALETTE.railSteel,
    roughness: 0.30,
    metalness: 0.82,
  });
  const hullBrassMat = createPartMaterial('hull', {
    color: MEDIUM_SAILBOAT_PALETTE.brassGold,
    roughness: 0.30,
    metalness: 0.84,
  });
  const anchorIronMat = createPartMaterial('hull', {
    color: '#48525C',
    roughness: 0.44,
    metalness: 0.68,
  });
  const ropeMat = createPartMaterial('hull', {
    color: MEDIUM_SAILBOAT_PALETTE.ropeTan,
    roughness: 0.88,
    metalness: 0.02,
  });
  const buoyOrangeMat = createPartMaterial('hull', {
    color: MEDIUM_SAILBOAT_PALETTE.buoyOrange,
    roughness: 0.62,
    metalness: 0.04,
  });
  const buoyWhiteMat = createPartMaterial('hull', {
    color: '#F5F7FA',
    roughness: 0.62,
    metalness: 0.04,
  });
  const bowLanternMat = createPartMaterial('hull', {
    color: '#FFE58A',
    emissive: new THREE.Color('#FFBA3B'),
    emissiveIntensity: 0.9,
    roughness: 0.22,
    metalness: 0.08,
  });

  // 1A. Lofted 4-tier reinforced hull sides (cleanly butt-jointed with zero coplanar overlap!)
  const hullThick = 0.11;
  for (const side of [1, -1] as const) {
    const rev = side === -1;

    // Tier 1: Varnished Planked Oak Lower Hull (keelY -> wlY)
    const lowerRings: THREE.Vector3[][] = HULL_SECTIONS.map((s) => [
      new THREE.Vector3(s.x, s.keelY, side * s.keelZ),
      new THREE.Vector3(s.x, s.wlY, side * s.wlZ),
      new THREE.Vector3(s.x, s.wlY, side * Math.max(0.01, s.wlZ - hullThick)),
      new THREE.Vector3(s.x, s.keelY, side * Math.max(0.01, s.keelZ - hullThick * 0.6)),
    ]);
    addMesh(hullGroup, createLoftedSectionGeometry(lowerRings, rev), hullOakMat, 'hull', `LowerOakHull_${side > 0 ? 'Port' : 'Stbd'}`, 28);

    // Tier 2: Crisp Navy Trim Stripe (strictly wlY -> navyTopY)
    const navyRings: THREE.Vector3[][] = HULL_SECTIONS.map((s) => {
      const t1 = (s.navyTopY - s.wlY) / Math.max(0.01, s.whiteTopY - s.wlY);
      const z1 = lerp(s.wlZ, s.midZ, t1);
      return [
        new THREE.Vector3(s.x, s.wlY + 0.001, side * (s.wlZ + 0.008)),
        new THREE.Vector3(s.x, s.navyTopY, side * (z1 + 0.008)),
        new THREE.Vector3(s.x, s.navyTopY, side * Math.max(0.01, z1 - hullThick)),
        new THREE.Vector3(s.x, s.wlY + 0.001, side * Math.max(0.01, s.wlZ - hullThick)),
      ];
    });
    addMesh(hullGroup, createLoftedSectionGeometry(navyRings, rev), hullNavyMat, 'hull', `NavyTrimStripe_${side > 0 ? 'Port' : 'Stbd'}`, 28);

    // Tier 3: Crisp White Upper Hull Topsides (strictly navyTopY -> whiteTopY)
    const whiteRings: THREE.Vector3[][] = HULL_SECTIONS.map((s) => {
      const t0 = (s.navyTopY - s.wlY) / Math.max(0.01, s.whiteTopY - s.wlY);
      const z0 = lerp(s.wlZ, s.midZ, t0);
      return [
        new THREE.Vector3(s.x, s.navyTopY + 0.001, side * z0),
        new THREE.Vector3(s.x, s.whiteTopY, side * s.midZ),
        new THREE.Vector3(s.x, s.whiteTopY, side * Math.max(0.01, s.midZ - hullThick)),
        new THREE.Vector3(s.x, s.navyTopY + 0.001, side * Math.max(0.01, z0 - hullThick)),
      ];
    });
    addMesh(hullGroup, createLoftedSectionGeometry(whiteRings, rev), hullWhiteMat, 'hull', `WhiteSheerBand_${side > 0 ? 'Port' : 'Stbd'}`, 28);

    // Tier 4: Warm Varnished Oak Bulwark & Gunwale Sheer (strictly whiteTopY -> sheerY)
    const upperRings: THREE.Vector3[][] = HULL_SECTIONS.map((s) => [
      new THREE.Vector3(s.x, s.whiteTopY + 0.001, side * s.midZ),
      new THREE.Vector3(s.x, s.sheerY, side * s.sheerZ),
      new THREE.Vector3(s.x, s.sheerY, side * Math.max(0.01, s.sheerZ - hullThick)),
      new THREE.Vector3(s.x, s.whiteTopY + 0.001, side * Math.max(0.01, s.midZ - hullThick)),
    ]);
    addMesh(hullGroup, createLoftedSectionGeometry(upperRings, rev), hullOakMat, 'hull', `OakBulwark_${side > 0 ? 'Port' : 'Stbd'}`, 28);

    // Protruding Dark Oak Rub-Rail Molding cleanly proud of the outer hull skin
    const rubRings: THREE.Vector3[][] = HULL_SECTIONS.map((s) => [
      new THREE.Vector3(s.x, s.whiteTopY - 0.028, side * (s.midZ + 0.048)),
      new THREE.Vector3(s.x, s.whiteTopY + 0.028, side * (s.midZ + 0.048)),
      new THREE.Vector3(s.x, s.whiteTopY + 0.028, side * (s.midZ + 0.003)),
      new THREE.Vector3(s.x, s.whiteTopY - 0.028, side * (s.midZ + 0.003)),
    ]);
    addMesh(hullGroup, createLoftedSectionGeometry(rubRings, rev), hullDarkOakMat, 'hull', `OakRubRail_${side > 0 ? 'Port' : 'Stbd'}`, 26);

    // Top Oak Gunwale Cap Rail seated strictly on top of OakBulwark (stops cleanly before SternGunwaleCap)
    const capRings: THREE.Vector3[][] = HULL_SECTIONS.map((s) => {
      const cx = Math.min(s.x, 3.835);
      const cs = sampleHullSection(cx);
      return [
        new THREE.Vector3(cx, cs.sheerY + 0.002, side * (cs.sheerZ + 0.050)),
        new THREE.Vector3(cx, cs.sheerY + 0.062, side * (cs.sheerZ + 0.050)),
        new THREE.Vector3(cx, cs.sheerY + 0.062, side * Math.max(0.0, cs.sheerZ - hullThick - 0.028)),
        new THREE.Vector3(cx, cs.sheerY + 0.002, side * Math.max(0.0, cs.sheerZ - hullThick - 0.028)),
      ];
    });
    addMesh(hullGroup, createLoftedSectionGeometry(capRings, rev), hullDarkOakMat, 'hull', `GunwaleCapRail_${side > 0 ? 'Port' : 'Stbd'}`, 24);
  }

  // 1B. Watertight Bottom Hull Belly (strictly below keelY between -keelZ..+keelZ — zero overlap with LowerOakHull!)
  const bottomRings: THREE.Vector3[][] = HULL_SECTIONS.map((s) => [
    new THREE.Vector3(s.x, s.keelY - 0.002, s.keelZ),
    new THREE.Vector3(s.x, s.keelY - 0.055, 0),
    new THREE.Vector3(s.x, s.keelY - 0.002, -s.keelZ),
    new THREE.Vector3(s.x, s.keelY + 0.055, -Math.max(0.01, s.keelZ - hullThick * 0.65)),
    new THREE.Vector3(s.x, s.keelY + 0.065, 0),
    new THREE.Vector3(s.x, s.keelY + 0.055, Math.max(0.01, s.keelZ - hullThick * 0.65)),
  ]);
  addMesh(hullGroup, createLoftedSectionGeometry(bottomRings, true), hullOakMat, 'hull', 'BottomHullSkin', 30);

  // Swept Deep Fin Keel (matches Side View profile!)
  const finKeelShape = new THREE.Shape();
  finKeelShape.moveTo(-0.78, 0.08);
  finKeelShape.lineTo(1.12, 0.08);
  finKeelShape.lineTo(1.06, -1.06);
  finKeelShape.quadraticCurveTo(0.98, -1.14, 0.80, -1.14);
  finKeelShape.lineTo(0.18, -1.14);
  finKeelShape.quadraticCurveTo(-0.02, -1.12, -0.14, -0.94);
  finKeelShape.closePath();
  const finKeelGeo = new THREE.ExtrudeGeometry(finKeelShape, { depth: 0.16, bevelEnabled: false });
  finKeelGeo.translate(0, 0, -0.08);
  addMesh(hullGroup, finKeelGeo, hullDarkOakMat, 'hull', 'DeepFinKeel', 24);

  // Aft Keel Skeg Deadwood supporting Auxiliary Propeller Shaft
  const aftSkegShape = new THREE.Shape();
  aftSkegShape.moveTo(1.65, 0.08);
  aftSkegShape.lineTo(3.15, 0.22);
  aftSkegShape.lineTo(3.06, -0.26);
  aftSkegShape.lineTo(1.85, -0.18);
  aftSkegShape.closePath();
  const aftSkegGeo = new THREE.ExtrudeGeometry(aftSkegShape, { depth: 0.12, bevelEnabled: false });
  aftSkegGeo.translate(0, 0, -0.06);
  addMesh(hullGroup, aftSkegGeo, hullDarkOakMat, 'hull', 'AftPropellerSkeg', 24);

  // Submerged Auxiliary 3-Blade Brass Propeller (matches Side View!)
  const propShaft = addMesh(
    hullGroup,
    new THREE.CylinderGeometry(0.032, 0.036, 0.42, 8),
    anchorIronMat,
    'hull',
    'AuxPropellerShaft',
    24
  );
  propShaft.rotation.z = Math.PI / 2 - 0.12;
  propShaft.position.set(3.18, -0.14, 0);

  const propellerPivot = new THREE.Group();
  propellerPivot.name = 'AuxiliaryBrassPropeller';
  propellerPivot.position.set(3.38, -0.17, 0);
  propellerPivot.rotation.z = -0.12;
  hullGroup.add(propellerPivot);

  const propCone = addMesh(propellerPivot, new THREE.ConeGeometry(0.052, 0.14, 8), hullBrassMat, 'hull', 'AuxPropCone', 22);
  propCone.rotation.z = -Math.PI / 2;
  propCone.position.x = 0.04;

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, 0);
  bladeShape.quadraticCurveTo(0.075, 0.07, 0.062, 0.17);
  bladeShape.quadraticCurveTo(0.0, 0.21, -0.058, 0.16);
  bladeShape.quadraticCurveTo(-0.068, 0.07, 0, 0);
  const bladeGeoTmpl = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.018, bevelEnabled: false });
  bladeGeoTmpl.translate(0, 0.015, -0.009);
  for (let b = 0; b < 3; b++) {
    const bh = new THREE.Group();
    bh.rotation.x = (b / 3) * Math.PI * 2;
    propellerPivot.add(bh);
    const bl = addMesh(bh, bladeGeoTmpl.clone(), hullBrassMat, 'hull', `AuxPropBlade_${b + 1}`, 24);
    bl.rotation.y = 0.52;
  }
  bladeGeoTmpl.dispose();

  // Curved Bow Stem Post sealing the prow
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3.75, 0.10, 0),
    new THREE.Vector3(-4.16, 0.42, 0),
    new THREE.Vector3(-4.34, 0.94, 0),
    new THREE.Vector3(-4.40, 1.50, 0),
  ]);
  addMesh(hullGroup, new THREE.TubeGeometry(stemCurve, 12, 0.095, 6, false), hullDarkOakMat, 'hull', 'BowStemPost', 24);

  // Full-Contour 4-Tier Stern Transom seated cleanly aft of hull sides (zero coplanar overlap!)
  const sternSec = HULL_SECTIONS[HULL_SECTIONS.length - 1];
  const makeTransomTier = (
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    mat: THREE.Material,
    name: string
  ) => {
    const sh = new THREE.Shape();
    sh.moveTo(-z0, y0);
    sh.lineTo(z0, y0);
    sh.lineTo(z1, y1);
    sh.lineTo(-z1, y1);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.11, bevelEnabled: false });
    g.rotateY(Math.PI / 2);
    g.translate(sternSec.x + 0.002, 0, 0);
    addMesh(hullGroup, g, mat, 'hull', name, 24);
  };
  const sternNavyTopZ = lerp(sternSec.wlZ, sternSec.midZ, (sternSec.navyTopY - sternSec.wlY) / (sternSec.whiteTopY - sternSec.wlY));
  makeTransomTier(sternSec.keelY, sternSec.wlY, sternSec.keelZ, sternSec.wlZ, hullOakMat, 'SternTransomLowerOak');
  makeTransomTier(sternSec.wlY + 0.001, sternSec.navyTopY, sternSec.wlZ + 0.008, sternNavyTopZ + 0.008, hullNavyMat, 'SternTransomNavyStripe');
  makeTransomTier(sternSec.navyTopY + 0.001, sternSec.whiteTopY, sternNavyTopZ, sternSec.midZ, hullWhiteMat, 'SternTransomWhiteBand');
  makeTransomTier(sternSec.whiteTopY + 0.001, sternSec.sheerY, sternSec.midZ, sternSec.sheerZ, hullOakMat, 'SternTransomUpperOak');

  const sternCap = addMesh(
    hullGroup,
    new THREE.BoxGeometry(0.14, 0.060, sternSec.sheerZ * 2 + 0.10),
    hullDarkOakMat,
    'hull',
    'SternGunwaleCap',
    22
  );
  sternCap.position.set(sternSec.x + 0.056, sternSec.sheerY + 0.032, 0);

  // Transom-Hung Pivoting Stern Rudder Assembly (matches Side & Stern Insets!)
  const rudderAssembly = new THREE.Group();
  rudderAssembly.name = 'SternRudderAssembly';
  rudderAssembly.position.set(sternSec.x + 0.15, 0.06, 0);
  hullGroup.add(rudderAssembly);

  const rudderPost = addMesh(
    rudderAssembly,
    new THREE.CylinderGeometry(0.052, 0.058, 1.82, 8),
    hullDarkOakMat,
    'hull',
    'SternRudderPost',
    24
  );
  rudderPost.position.set(0.05, 0.34, 0);

  for (const hy of [0.34, 0.94]) {
    const pintle = addMesh(
      rudderAssembly,
      new THREE.BoxGeometry(0.22, 0.08, 0.16),
      anchorIronMat,
      'hull',
      'RudderPintleBracket',
      22
    );
    pintle.position.set(0.01, hy, 0);
  }

  const rudderHead = addMesh(
    rudderAssembly,
    new THREE.BoxGeometry(0.32, 0.09, 0.16),
    hullDarkOakMat,
    'hull',
    'SternRudderHead',
    22
  );
  rudderHead.position.set(-0.04, 1.24, 0);

  const rudderBladeShape = new THREE.Shape();
  rudderBladeShape.moveTo(0.0, 0.38);
  rudderBladeShape.lineTo(0.36, 0.32);
  rudderBladeShape.lineTo(0.30, -0.58);
  rudderBladeShape.lineTo(-0.06, -0.54);
  rudderBladeShape.closePath();
  const rudderBladeGeo = new THREE.ExtrudeGeometry(rudderBladeShape, { depth: 0.08, bevelEnabled: false });
  rudderBladeGeo.translate(0.02, 0, -0.04);
  addMesh(rudderAssembly, rudderBladeGeo, hullOakMat, 'hull', 'SternRudderBlade', 22);

  // 1C. Walkaround Side Decks, Bow Foredeck & Aft Transom Deck (strictly butt-jointed with zero coplanar wood overlap!)
  const mainDeckY = 1.06;
  const cabinX0 = -2.35;
  const cabinX1 = 1.15;
  const cabinHalfZ = 0.94;
  const cockpitX1 = 3.55;
  const cockpitHalfZ = 1.04;

  // Bow Anchor Locker Deck (-4.24 .. -3.39) — stays intact in Cutaway mode with anchor, rope & lantern!
  const bowDeckRings: THREE.Vector3[][] = [];
  for (const x of [-4.24, -3.95, -3.75, -3.39]) {
    const hw = Math.max(0.06, hullOuterHalfWidthAt(x, mainDeckY) - hullThick + 0.012);
    bowDeckRings.push([
      new THREE.Vector3(x, mainDeckY, hw),
      new THREE.Vector3(x, mainDeckY, -hw),
      new THREE.Vector3(x, mainDeckY - 0.08, -hw * 0.95),
      new THREE.Vector3(x, mainDeckY - 0.08, hw * 0.95),
    ]);
  }
  addMesh(hullGroup, createLoftedSectionGeometry(bowDeckRings, false), deckTeakMat, 'hull', 'BowAnchorLockerDeck', 28);

  // Port & Starboard Walkaround Side Decks split cleanly between Cabin Zone & Cockpit Zone (zero overlap!)
  for (const side of [1, -1] as const) {
    const rev = side === -1;

    const cabWalkRings: THREE.Vector3[][] = [];
    for (const x of [-2.35, -1.80, -0.50, 0.85, 1.15]) {
      const outerZ = Math.max(cabinHalfZ + 0.06, hullOuterHalfWidthAt(x, mainDeckY) - hullThick + 0.015);
      const innerZ = cabinHalfZ;
      cabWalkRings.push([
        new THREE.Vector3(x, mainDeckY - 0.08, side * outerZ),
        new THREE.Vector3(x, mainDeckY, side * outerZ),
        new THREE.Vector3(x, mainDeckY, side * innerZ),
        new THREE.Vector3(x, mainDeckY - 0.08, side * innerZ),
      ]);
    }
    addMesh(hullGroup, createLoftedSectionGeometry(cabWalkRings, rev), deckTeakMat, 'hull', `SideWalkwayCabin_${side > 0 ? 'Port' : 'Stbd'}`, 28);

    const cockWalkRings: THREE.Vector3[][] = [];
    for (const x of [1.154, 2.05, 3.10, 3.516]) {
      const outerZ = Math.max(cockpitHalfZ + 0.04, hullOuterHalfWidthAt(x, mainDeckY) - hullThick + 0.015);
      const innerZ = cockpitHalfZ - 0.04;
      cockWalkRings.push([
        new THREE.Vector3(x, mainDeckY - 0.08, side * outerZ),
        new THREE.Vector3(x, mainDeckY, side * outerZ),
        new THREE.Vector3(x, mainDeckY, side * innerZ),
        new THREE.Vector3(x, mainDeckY - 0.08, side * innerZ),
      ]);
    }
    addMesh(hullGroup, createLoftedSectionGeometry(cockWalkRings, rev), deckTeakMat, 'hull', `SideWalkwayCockpit_${side > 0 ? 'Port' : 'Stbd'}`, 28);
  }

  // Aft Stern Deck Bridge (3.52 .. 3.84 — cleanly aft of SideWalkwayCockpit!)
  const aftDeckRings: THREE.Vector3[][] = [];
  for (const x of [3.52, 3.84]) {
    const hw = Math.max(0.10, hullOuterHalfWidthAt(x, mainDeckY) - hullThick + 0.015);
    aftDeckRings.push([
      new THREE.Vector3(x, mainDeckY, hw),
      new THREE.Vector3(x, mainDeckY, -hw),
      new THREE.Vector3(x, mainDeckY - 0.08, -hw * 0.95),
      new THREE.Vector3(x, mainDeckY - 0.08, hw * 0.95),
    ]);
  }
  addMesh(hullGroup, createLoftedSectionGeometry(aftDeckRings, false), deckTeakMat, 'hull', 'AftSternDeckSlab', 26);

  // 1D. Long Tapered Wooden Bowsprit, Bobstay, Anchor, Coiled Rope & Bow Brass Lantern
  const bowspritBase = new THREE.Vector3(-3.88, 1.38, 0);
  const bowspritTip = new THREE.Vector3(-5.58, 1.62, 0);
  const spritData = createRodBetween(bowspritBase, bowspritTip, 0.068, 8);
  const bowsprit = addMesh(hullGroup, spritData.geo, hullDarkOakMat, 'hull', 'WoodenBowsprit', 24);
  bowsprit.position.copy(spritData.pos);
  bowsprit.quaternion.copy(spritData.quat);

  const spritBand = addMesh(hullGroup, new THREE.BoxGeometry(0.18, 0.18, 0.22), anchorIronMat, 'hull', 'BowspritGammonIron', 22);
  spritBand.position.set(-4.34, 1.44, 0);

  // Bobstay cable from bowsprit tip back to lower bow stem
  const bobstayData = createRodBetween(new THREE.Vector3(-5.48, 1.58, 0), new THREE.Vector3(-4.18, 0.56, 0), 0.015, 6);
  const bobstay = addMesh(hullGroup, bobstayData.geo, anchorIronMat, 'hull', 'BowspritBobstay', 0);
  bobstay.position.copy(bobstayData.pos);
  bobstay.quaternion.copy(bobstayData.quat);

  // Forged Iron Bow Anchor on Foredeck Anchor Locker
  const anchorGroup = new THREE.Group();
  anchorGroup.name = 'BowIronAnchor';
  anchorGroup.position.set(-3.76, mainDeckY + 0.05, 0.0);
  hullGroup.add(anchorGroup);

  addMesh(anchorGroup, new THREE.BoxGeometry(0.68, 0.06, 0.07), anchorIronMat, 'hull', 'BowAnchorShank', 24);
  const anchorStock = addMesh(anchorGroup, new THREE.BoxGeometry(0.06, 0.06, 0.40), anchorIronMat, 'hull', 'BowAnchorStock', 24);
  anchorStock.position.set(-0.22, 0.02, 0);
  const anchorRing = addMesh(anchorGroup, new THREE.TorusGeometry(0.075, 0.02, 6, 12), anchorIronMat, 'hull', 'BowAnchorRing', 0);
  anchorRing.rotation.x = Math.PI / 2;
  anchorRing.position.set(-0.38, 0.01, 0);

  const flukeArc = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.06, 0.01, -0.32),
    new THREE.Vector3(0.32, 0.01, -0.16),
    new THREE.Vector3(0.37, 0.01, 0),
    new THREE.Vector3(0.32, 0.01, 0.16),
    new THREE.Vector3(0.06, 0.01, 0.32),
  ]);
  addMesh(anchorGroup, new THREE.TubeGeometry(flukeArc, 14, 0.03, 6, false), anchorIronMat, 'hull', 'BowAnchorArms', 28);
  for (const side of [1, -1] as const) {
    const fluke = addMesh(anchorGroup, new THREE.ConeGeometry(0.062, 0.14, 4), anchorIronMat, 'hull', `BowAnchorFluke_${side > 0 ? 'Port' : 'Stbd'}`, 20);
    fluke.rotation.z = Math.PI / 2;
    fluke.rotation.y = side * 0.4;
    fluke.position.set(0.02, 0.01, side * 0.34);
  }

  // Coiled Anchor Rope & Brass Bow Lantern on Anchor Locker Deck
  for (let r = 0; r < 4; r++) {
    const coil = addMesh(hullGroup, new THREE.TorusGeometry(0.075 + r * 0.038, 0.022, 6, 14), ropeMat, 'hull', `BowRopeCoil_${r}`, 0);
    coil.rotation.x = Math.PI / 2;
    coil.position.set(-3.52, mainDeckY + 0.024 + (r === 0 ? 0.018 : 0), 0.38);
  }
  const bowLanternBase = addMesh(hullGroup, new THREE.CylinderGeometry(0.085, 0.105, 0.06, 8), hullBrassMat, 'hull', 'BowLanternBase', 24);
  bowLanternBase.position.set(-3.52, mainDeckY + 0.03, -0.38);
  const bowLanternGlass = addMesh(hullGroup, new THREE.CylinderGeometry(0.07, 0.07, 0.14, 8), bowLanternMat, 'hull', 'BowLanternGlow', 26);
  bowLanternGlass.position.set(-3.52, mainDeckY + 0.13, -0.38);
  const bowLanternCap = addMesh(hullGroup, new THREE.ConeGeometry(0.095, 0.08, 8), hullBrassMat, 'hull', 'BowLanternCap', 24);
  bowLanternCap.position.set(-3.52, mainDeckY + 0.24, -0.38);

  // 1E. Full Perimeter Stainless Deck Railings (Stanchions + Twin Lifelines + Bow Pulpit + Stern Pushpit)
  const railXs = [-4.15, -3.35, -2.35, -1.25, -0.15, 0.95, 2.05, 3.05, 3.74];
  const railH = 0.42;
  for (const side of [1, -1] as const) {
    const topPts: THREE.Vector3[] = [];
    const midPts: THREE.Vector3[] = [];

    for (let i = 0; i < railXs.length; i++) {
      const rx = railXs[i];
      const s = sampleHullSection(rx);
      const rz = side * (s.sheerZ - 0.04);
      const baseY = s.sheerY + 0.05;

      const post = addMesh(
        hullGroup,
        new THREE.CylinderGeometry(0.018, 0.020, railH, 6),
        railSteelMat,
        'hull',
        `RailStanchion_${side > 0 ? 'P' : 'S'}_${i}`,
        0
      );
      post.position.set(rx, baseY + railH / 2, rz);

      topPts.push(new THREE.Vector3(rx, baseY + railH, rz));
      midPts.push(new THREE.Vector3(rx, baseY + railH * 0.52, rz));
    }

    for (let i = 0; i < topPts.length - 1; i++) {
      const topBar = createRodBetween(topPts[i], topPts[i + 1], 0.017, 6);
      const tm = addMesh(hullGroup, topBar.geo, railSteelMat, 'hull', `TopRail_${side > 0 ? 'P' : 'S'}_${i}`, 0);
      tm.position.copy(topBar.pos);
      tm.quaternion.copy(topBar.quat);

      const midBar = createRodBetween(midPts[i], midPts[i + 1], 0.012, 5);
      const mm = addMesh(hullGroup, midBar.geo, railSteelMat, 'hull', `MidLifeline_${side > 0 ? 'P' : 'S'}_${i}`, 0);
      mm.position.copy(midBar.pos);
      mm.quaternion.copy(midBar.quat);
    }
  }
  // Bow pulpit & stern pushpit crossbars closing the railings cleanly
  const bowTopL = new THREE.Vector3(-4.15, sampleHullSection(-4.15).sheerY + 0.05 + railH, sampleHullSection(-4.15).sheerZ - 0.04);
  const bowTopR = new THREE.Vector3(-4.15, sampleHullSection(-4.15).sheerY + 0.05 + railH, -(sampleHullSection(-4.15).sheerZ - 0.04));
  const bowTipPulpit = new THREE.Vector3(-4.52, sampleHullSection(-4.35).sheerY + 0.05 + railH, 0);
  for (const [a, b, nm] of [
    [bowTopL, bowTipPulpit, 'BowPulpitPort'],
    [bowTopR, bowTipPulpit, 'BowPulpitStbd'],
  ] as const) {
    const bar = createRodBetween(a, b, 0.018, 6);
    const m = addMesh(hullGroup, bar.geo, railSteelMat, 'hull', nm, 0);
    m.position.copy(bar.pos);
    m.quaternion.copy(bar.quat);
  }
  // Aft stern pushpit split railings (leaving narrow gap for rudder head)
  const sternRailY = sampleHullSection(3.74).sheerY + 0.05 + railH;
  const sternRailZ = sampleHullSection(3.74).sheerZ - 0.04;
  for (const side of [1, -1] as const) {
    const a = new THREE.Vector3(3.74, sternRailY, side * sternRailZ);
    const b = new THREE.Vector3(3.74, sternRailY, side * 0.34);
    const bar = createRodBetween(a, b, 0.017, 6);
    const m = addMesh(hullGroup, bar.geo, railSteelMat, 'hull', `SternPushpit_${side > 0 ? 'Port' : 'Stbd'}`, 0);
    m.position.copy(bar.pos);
    m.quaternion.copy(bar.quat);
  }

  // 1F. Classic Orange & White Life Preserver Ring mounted on Port Hull Side (matches Hero & Side Views!)
  const buoyGroup = new THREE.Group();
  buoyGroup.name = 'PortLifePreserverRing';
  buoyGroup.position.set(1.62, 0.90, sampleHullSection(1.62).midZ + 0.11);
  buoyGroup.rotation.y = 0.06;
  hullGroup.add(buoyGroup);

  addMesh(buoyGroup, new THREE.TorusGeometry(0.28, 0.075, 8, 16), buoyOrangeMat, 'hull', 'LifebuoyOrangeRing', 28);
  for (let b = 0; b < 4; b++) {
    const a = (b / 4) * Math.PI * 2 + Math.PI / 4;
    const strap = addMesh(buoyGroup, new THREE.TorusGeometry(0.081, 0.02, 6, 10), buoyWhiteMat, 'hull', `LifebuoyStrap_${b}`, 0);
    strap.position.set(Math.cos(a) * 0.28, Math.sin(a) * 0.28, 0);
    strap.rotation.z = a + Math.PI / 2;
    strap.rotation.y = Math.PI / 2;
  }

  // =========================================================================
  // MODULE 2: RAISED WOODEN CABIN (COACHROOF), 6 BRASS PORTHOLES & HATCH
  // (Supports live Cabin Cutaway lift/fade to reveal Module 3 Interior!)
  // =========================================================================
  const cabinExportRoot = new THREE.Group();
  cabinExportRoot.name = 'CabinAndInteriorAssembly';
  exportRoot.add(cabinExportRoot);

  const cabinGroup = new THREE.Group();
  cabinGroup.name = 'RaisedWoodenCabinRoof';
  cabinExportRoot.add(cabinGroup);
  registerExplodable('cabin', cabinGroup, [0, 1.35, 0]);

  const cabinOakMat = createPartMaterial('cabin', {
    map: cabinOakTex,
    roughness: 0.68,
    metalness: 0.06,
  });
  const cabinDarkMat = createPartMaterial('cabin', {
    color: MEDIUM_SAILBOAT_PALETTE.hullOakDark,
    roughness: 0.64,
    metalness: 0.08,
  });
  const cabinBrassMat = createPartMaterial('cabin', {
    color: MEDIUM_SAILBOAT_PALETTE.brassGold,
    roughness: 0.28,
    metalness: 0.85,
  });
  const portholeGlassMat = createPartMaterial('cabin', {
    color: MEDIUM_SAILBOAT_PALETTE.portholeGlass,
    roughness: 0.14,
    metalness: 0.62,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  portholeGlassMat.userData.isGlass = true;

  const cabinDeckTeakMat = createPartMaterial('cabin', {
    map: deckTeakTex,
    roughness: 0.74,
    metalness: 0.05,
  });

  const cabBaseY = mainDeckY + 0.002;
  const cabTopY = 1.66;
  const cabH = cabTopY - 0.004 - cabBaseY;
  const cabWallT = 0.09;
  const cabLen = cabinX1 - cabinX0; // 3.50
  const cabMidX = (cabinX0 + cabinX1) / 2; // -0.60

  // Removable Forward Bunk Bay Foredeck (-3.384 .. -2.356) — strictly butt-jointed with Bow Deck & Side Walkways!
  const bunkDeckRings: THREE.Vector3[][] = [];
  for (const x of [-3.384, -2.90, -2.356]) {
    const hw = Math.max(0.10, hullOuterHalfWidthAt(x, mainDeckY) - hullThick + 0.014);
    bunkDeckRings.push([
      new THREE.Vector3(x, mainDeckY, hw),
      new THREE.Vector3(x, mainDeckY, -hw),
      new THREE.Vector3(x, mainDeckY - 0.08, -hw * 0.95),
      new THREE.Vector3(x, mainDeckY - 0.08, hw * 0.95),
    ]);
  }
  addMesh(cabinGroup, createLoftedSectionGeometry(bunkDeckRings, false), cabinDeckTeakMat, 'cabin', 'ForwardBunkForedeckCover', 28);

  // Cabin Port & Starboard Side Trunk Walls + 3 Brass Portholes per side
  for (const side of [1, -1] as const) {
    const sideWall = addMesh(
      cabinGroup,
      new THREE.BoxGeometry(cabLen, cabH, cabWallT),
      cabinOakMat,
      'cabin',
      `CabinTrunkWall_${side > 0 ? 'Port' : 'Stbd'}`,
      24
    );
    sideWall.position.set(cabMidX, cabBaseY + cabH / 2, side * (cabinHalfZ - cabWallT / 2));

    // 3 Brass Portholes along each side wall (matches Hero & Side Views!)
    for (let p = 0; p < 3; p++) {
      const px = -1.55 + p * 0.92;
      const py = cabBaseY + cabH * 0.54;
      const pz = side * (cabinHalfZ + 0.012);

      const bezel = addMesh(
        cabinGroup,
        new THREE.TorusGeometry(0.135, 0.028, 7, 14),
        cabinBrassMat,
        'cabin',
        `PortholeBezel_${side > 0 ? 'P' : 'S'}_${p}`,
        26
      );
      bezel.position.set(px, py, pz);

      const pane = addMesh(
        cabinGroup,
        new THREE.CylinderGeometry(0.125, 0.125, 0.025, 12),
        portholeGlassMat,
        'cabin',
        `PortholeGlass_${side > 0 ? 'P' : 'S'}_${p}`,
        0
      );
      pane.rotation.x = Math.PI / 2;
      pane.position.set(px, py, side * (cabinHalfZ + 0.008));
    }
  }

  // Forward Cabin Bulkhead Trunk Wall cleanly inset BETWEEN the two side walls (zero corner z-fighting!)
  const frontWall = addMesh(
    cabinGroup,
    new THREE.BoxGeometry(cabWallT, cabH, (cabinHalfZ - cabWallT) * 2 - 0.004),
    cabinOakMat,
    'cabin',
    'CabinFrontWall',
    24
  );
  frontWall.position.set(cabinX0 + cabWallT / 2, cabBaseY + cabH / 2, 0);

  // Aft Cabin Wall wings cleanly inset BETWEEN side walls and companionway doorway (z: -0.34 .. +0.34 open!)
  for (const side of [1, -1] as const) {
    const wingW = cabinHalfZ - cabWallT - 0.34 - 0.002;
    const aftWing = addMesh(
      cabinGroup,
      new THREE.BoxGeometry(cabWallT, cabH, wingW),
      cabinOakMat,
      'cabin',
      `CabinAftWall_${side > 0 ? 'Port' : 'Stbd'}`,
      24
    );
    aftWing.position.set(cabinX1 - cabWallT / 2, cabBaseY + cabH / 2, side * (0.34 + wingW / 2));
  }

  // Coachroof Main Decking (strictly butt-jointed at x = 0.48 — zero overlap between forward slab & aft wings!)
  const roofFwdX0 = cabinX0 - 0.05; // -2.40
  const roofFwdX1 = 0.478;
  const roofFwdLen = roofFwdX1 - roofFwdX0;
  const roofThick = 0.082;
  const roofFwd = addMesh(
    cabinGroup,
    new THREE.BoxGeometry(roofFwdLen, roofThick, cabinHalfZ * 2 + 0.12),
    cabinOakMat,
    'cabin',
    'CoachroofForwardSlab',
    22
  );
  roofFwd.position.set((roofFwdX0 + roofFwdX1) / 2, cabTopY + roofThick / 2, 0);

  // Side coachroof wings flanking the sliding companionway hatchway (x: 0.482 .. cabinX1 + 0.04)
  const roofAftX0 = 0.482;
  const roofAftX1 = cabinX1 + 0.04;
  const hatchZoneLen = roofAftX1 - roofAftX0;
  for (const side of [1, -1] as const) {
    const wingZ = cabinHalfZ + 0.06 - 0.35;
    const roofWing = addMesh(
      cabinGroup,
      new THREE.BoxGeometry(hatchZoneLen, roofThick, wingZ),
      cabinOakMat,
      'cabin',
      `CoachroofAftWing_${side > 0 ? 'Port' : 'Stbd'}`,
      22
    );
    roofWing.position.set((roofAftX0 + roofAftX1) / 2, cabTopY + roofThick / 2, side * (0.35 + wingZ / 2));

    // Sliding hatch guide tracks seated strictly on top of roof slab
    const track = addMesh(
      cabinGroup,
      new THREE.BoxGeometry(hatchZoneLen + 0.38, 0.052, 0.064),
      cabinDarkMat,
      'cabin',
      `CompanionwaySlideTrack_${side > 0 ? 'Port' : 'Stbd'}`,
      22
    );
    track.position.set(0.64, cabTopY + roofThick + 0.027, side * 0.36);

    // Classic Varnished Oak Cabin Roof Handrails (posts strictly below bar, zero coplanar side overlap!)
    const railLen = 2.55;
    const railBar = addMesh(
      cabinGroup,
      new THREE.BoxGeometry(railLen, 0.042, 0.046),
      cabinDarkMat,
      'cabin',
      `CabinRoofHandrail_${side > 0 ? 'Port' : 'Stbd'}`,
      24
    );
    railBar.position.set(-0.62, cabTopY + roofThick + 0.080, side * (cabinHalfZ - 0.14));
    for (let st = 0; st < 4; st++) {
      const sx = -1.78 + (st / 3) * (railLen - 0.22);
      const post = addMesh(
        cabinGroup,
        new THREE.BoxGeometry(0.052, 0.056, 0.036),
        cabinDarkMat,
        'cabin',
        `CabinHandrailPost_${side > 0 ? 'P' : 'S'}_${st}`,
        24
      );
      post.position.set(sx, cabTopY + roofThick + 0.030, side * (cabinHalfZ - 0.14));
    }
  }

  // Forward Wooden Deck Skylight / Escape Hatch seated strictly on top of coachroof
  const fwdHatchFrame = addMesh(
    cabinGroup,
    new THREE.BoxGeometry(0.58, 0.080, 0.64),
    cabinDarkMat,
    'cabin',
    'ForwardSkylightHatch',
    22
  );
  fwdHatchFrame.position.set(-1.90, cabTopY + roofThick + 0.041, 0);
  const fwdHatchGlass = addMesh(
    cabinGroup,
    new THREE.BoxGeometry(0.42, 0.024, 0.48),
    portholeGlassMat,
    'cabin',
    'ForwardSkylightGlass',
    0
  );
  fwdHatchGlass.position.set(-1.90, cabTopY + roofThick + 0.084, 0);

  // Sliding Cabin Entryway Hatch gliding cleanly ON TOP of guide tracks (zero wood clipping!)
  const slidingHatch = new THREE.Group();
  slidingHatch.name = 'SlidingCabinEntrywayHatch';
  slidingHatch.position.set(0.62, cabTopY + roofThick + 0.083, 0); // Partially slid open by default like the Cockpit Inset!
  cabinGroup.add(slidingHatch);

  addMesh(slidingHatch, new THREE.BoxGeometry(0.68, 0.054, 0.72), cabinOakMat, 'cabin', 'SlidingHatchLid', 22);
  const hatchHandle = addMesh(slidingHatch, new THREE.BoxGeometry(0.05, 0.04, 0.24), cabinBrassMat, 'cabin', 'SlidingHatchHandle', 24);
  hatchHandle.position.set(0.28, 0.048, 0);

  // =========================================================================
  // MODULE 3: CABIN INTERIOR — FORWARD BUNK BEDS, CHART TABLE, SALOON & MAP
  // (Faithful 3D build of the Top View Forward Cabin Cutaway & Cockpit Inset!)
  // =========================================================================
  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'CabinInteriorAndBunks';
  cabinExportRoot.add(interiorGroup);
  registerExplodable('interior', interiorGroup, [0, 0.55, 0]);

  const intWoodMat = createPartMaterial('interior', {
    map: deckTeakTex,
    roughness: 0.72,
    metalness: 0.04,
  });
  const intTrimMat = createPartMaterial('interior', {
    color: '#735030',
    roughness: 0.70,
    metalness: 0.06,
  });
  const bunkMattressMat = createPartMaterial('interior', {
    color: MEDIUM_SAILBOAT_PALETTE.bunkSlate,
    roughness: 0.88,
    metalness: 0.02,
  });
  const pillowMat = createPartMaterial('interior', {
    color: '#D9DFE6',
    roughness: 0.90,
    metalness: 0.02,
  });
  const setteeNavyMat = createPartMaterial('interior', {
    color: MEDIUM_SAILBOAT_PALETTE.setteeNavy,
    roughness: 0.86,
    metalness: 0.04,
  });
  const mapGlowMat = createPartMaterial('interior', {
    map: mapTex,
    emissiveMap: mapTex,
    emissive: new THREE.Color('#FFDD99'),
    emissiveIntensity: 0.42,
    roughness: 0.48,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const intBrassMat = createPartMaterial('interior', {
    color: MEDIUM_SAILBOAT_PALETTE.brassGold,
    roughness: 0.32,
    metalness: 0.82,
  });

  // 3A. Recessed Cabin Interior Sole Floor (y = 0.28, strictly inside inner oak hull & forward of aft bulkhead)
  const cabinSoleY = 0.28;
  const underDeckTopY = mainDeckY - 0.084;
  const soleRings: THREE.Vector3[][] = [];
  for (const x of [-3.36, -2.90, -1.80, -0.50, 0.85, 1.07]) {
    const hw = Math.max(0.16, hullOuterHalfWidthAt(x, cabinSoleY) - hullThick - 0.02);
    soleRings.push([
      new THREE.Vector3(x, cabinSoleY, hw),
      new THREE.Vector3(x, cabinSoleY, -hw),
      new THREE.Vector3(x, cabinSoleY - 0.06, -hw * 0.92),
      new THREE.Vector3(x, cabinSoleY - 0.06, hw * 0.92),
    ]);
  }
  addMesh(interiorGroup, createLoftedSectionGeometry(soleRings, false), intWoodMat, 'interior', 'CabinInteriorSoleFloor', 28);

  // Interior Forepeak Bulkhead closing off the bow anchor locker (strictly below deck slab & inside hull!)
  const foreBulkH = underDeckTopY - (cabinSoleY + 0.002);
  const foreBulkW = Math.max(0.4, (hullOuterHalfWidthAt(-3.40, 0.52) - hullThick - 0.02) * 2);
  const foreBulkhead = addMesh(
    interiorGroup,
    new THREE.BoxGeometry(0.08, foreBulkH, foreBulkW),
    intTrimMat,
    'interior',
    'ForepeakBulkhead',
    24
  );
  foreBulkhead.position.set(-3.42, cabinSoleY + 0.002 + foreBulkH / 2, 0);

  // Lower Aft Cabin Bulkhead Wall strictly beneath deck slab (flanking companionway steps)
  for (const side of [1, -1] as const) {
    const lowWing = addMesh(
      interiorGroup,
      new THREE.BoxGeometry(0.075, foreBulkH, 0.80),
      intTrimMat,
      'interior',
      `SaloonAftBulkhead_${side > 0 ? 'Port' : 'Stbd'}`,
      24
    );
    lowWing.position.set(1.11, cabinSoleY + 0.002 + foreBulkH / 2, side * 0.74);
  }

  // 3B. Twin Forward Bunk Beds (Port & Starboard: x = -3.26 .. -2.02)
  for (const side of [1, -1] as const) {
    const bunkGroup = new THREE.Group();
    bunkGroup.name = `ForwardBunkBed_${side > 0 ? 'Port' : 'Stbd'}`;
    bunkGroup.position.set(-2.64, cabinSoleY + 0.002, side * 0.56);
    bunkGroup.rotation.y = side * 0.14; // Follow bow hull taper cleanly!
    interiorGroup.add(bunkGroup);

    const frame = addMesh(bunkGroup, new THREE.BoxGeometry(1.16, 0.24, 0.52), intTrimMat, 'interior', `BunkFrame_${side > 0 ? 'Port' : 'Stbd'}`, 22);
    frame.position.y = 0.12;

    const mattress = addMesh(bunkGroup, new THREE.BoxGeometry(1.10, 0.11, 0.46), bunkMattressMat, 'interior', `BunkMattress_${side > 0 ? 'Port' : 'Stbd'}`, 24);
    mattress.position.y = 0.296;

    const blanketFold = addMesh(bunkGroup, new THREE.BoxGeometry(0.72, 0.03, 0.47), setteeNavyMat, 'interior', `BunkBlanket_${side > 0 ? 'Port' : 'Stbd'}`, 26);
    blanketFold.position.set(0.18, 0.368, 0);

    const pillow = addMesh(bunkGroup, new THREE.BoxGeometry(0.24, 0.08, 0.34), pillowMat, 'interior', `BunkPillow_${side > 0 ? 'Port' : 'Stbd'}`, 24);
    pillow.position.set(-0.38, 0.393, 0);
  }

  // 3C. Chart Table (Starboard), Wooden Storage Crate (Port) & Central Mast Pillar (x = -1.25)
  const chartDesk = addMesh(interiorGroup, new THREE.BoxGeometry(0.68, 0.54, 0.46), intTrimMat, 'interior', 'NavigationChartDesk', 22);
  chartDesk.position.set(-1.55, cabinSoleY + 0.272, -0.78);
  const chartMapSheet = addMesh(interiorGroup, new THREE.PlaneGeometry(0.56, 0.38), mapGlowMat, 'interior', 'ChartDeskNauticalMap', 0);
  chartMapSheet.rotation.x = -Math.PI / 2;
  chartMapSheet.position.set(-1.55, cabinSoleY + 0.546, -0.78);

  const storageCrate = addMesh(interiorGroup, new THREE.BoxGeometry(0.54, 0.44, 0.48), intTrimMat, 'interior', 'CabinStorageCrate', 22);
  storageCrate.position.set(-1.52, cabinSoleY + 0.222, 0.74);

  // Central Structural Mast Compression Pillar seated cleanly between Cabin Sole and Coachroof underside
  const pillarH = cabTopY - 0.004 - (cabinSoleY + 0.002);
  const mastPillar = addMesh(
    interiorGroup,
    new THREE.CylinderGeometry(0.10, 0.12, pillarH, 10),
    intTrimMat,
    'interior',
    'InteriorMastPillar',
    24
  );
  mastPillar.position.set(-1.25, cabinSoleY + 0.002 + pillarH / 2, 0);

  // 3D. Main Saloon: Twin Opposing Navy Settee Sofas + Central Illuminated Map Table + Companionway Steps
  for (const side of [1, -1] as const) {
    const sofaBase = addMesh(interiorGroup, new THREE.BoxGeometry(1.38, 0.24, 0.46), intTrimMat, 'interior', `SaloonSofaBase_${side > 0 ? 'Port' : 'Stbd'}`, 22);
    sofaBase.position.set(-0.18, cabinSoleY + 0.12, side * 0.80);

    const sofaCushion = addMesh(interiorGroup, new THREE.BoxGeometry(1.34, 0.12, 0.44), setteeNavyMat, 'interior', `SaloonSofaSeat_${side > 0 ? 'Port' : 'Stbd'}`, 24);
    sofaCushion.position.set(-0.18, cabinSoleY + 0.30, side * 0.78);

    const sofaBack = addMesh(interiorGroup, new THREE.BoxGeometry(1.34, 0.34, 0.11), setteeNavyMat, 'interior', `SaloonSofaBack_${side > 0 ? 'Port' : 'Stbd'}`, 24);
    sofaBack.position.set(-0.18, cabinSoleY + 0.48, side * 0.96);
  }

  // Central Saloon Map & Dining Table (positioned right under the open companionway view!)
  const tablePedestal = addMesh(interiorGroup, new THREE.CylinderGeometry(0.08, 0.16, 0.50, 8), intTrimMat, 'interior', 'SaloonTablePedestal', 24);
  tablePedestal.position.set(0.12, cabinSoleY + 0.25, 0);

  const tableTop = addMesh(interiorGroup, new THREE.BoxGeometry(0.96, 0.06, 0.68), intWoodMat, 'interior', 'SaloonMapTableTop', 22);
  tableTop.position.set(0.12, cabinSoleY + 0.52, 0);

  const saloonMap = addMesh(interiorGroup, new THREE.PlaneGeometry(0.76, 0.54), mapGlowMat, 'interior', 'SaloonGlowingMapChart', 0);
  saloonMap.rotation.x = -Math.PI / 2;
  saloonMap.position.set(0.12, cabinSoleY + 0.555, 0);

  // Warm Brass Cabin Lantern hanging above the Map Table
  const cabinLamp = addMesh(interiorGroup, new THREE.CylinderGeometry(0.06, 0.08, 0.11, 8), intBrassMat, 'interior', 'SaloonOverheadLamp', 24);
  cabinLamp.position.set(0.12, cabTopY - 0.14, 0);

  // 3 Wooden Companionway Entry Steps descending from Aft Cockpit into Cabin
  for (let st = 0; st < 3; st++) {
    const step = addMesh(interiorGroup, new THREE.BoxGeometry(0.16, 0.045, 0.62), intTrimMat, 'interior', `CompanionwayStep_${st}`, 22);
    step.position.set(1.00 - st * 0.14, cabinSoleY + 0.64 - st * 0.20, 0);
  }

  // =========================================================================
  // MODULE 4: TALL MAST W/ SPREADERS, STANDING RIGGING, BOOM & BILLOWING SAILS
  // =========================================================================
  const rigGroup = new THREE.Group();
  rigGroup.name = 'TallMastSpreadersAndSails';
  exportRoot.add(rigGroup);
  registerExplodable('rig', rigGroup, [0, 1.45, 0]);

  const mastOakMat = createPartMaterial('rig', {
    map: hullOakTex,
    roughness: 0.64,
    metalness: 0.08,
  });
  const rigIronMat = createPartMaterial('rig', {
    color: '#46505A',
    roughness: 0.42,
    metalness: 0.72,
  });
  const rigBrassMat = createPartMaterial('rig', {
    color: MEDIUM_SAILBOAT_PALETTE.brassGold,
    roughness: 0.28,
    metalness: 0.85,
  });
  const shroudCableMat = createPartMaterial('rig', {
    color: '#A9B5C0',
    roughness: 0.36,
    metalness: 0.76,
  });
  const sailMat = createPartMaterial('rig', {
    map: sailTex,
    roughness: 0.86,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const pennantRedMat = createPartMaterial('rig', {
    color: '#D6453A',
    roughness: 0.65,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const mainsheetRopeMat = createPartMaterial('rig', {
    color: MEDIUM_SAILBOAT_PALETTE.ropeTan,
    roughness: 0.88,
    metalness: 0.02,
  });

  // 4A. Tall Tapered Wooden Mast stepped cleanly on top of coachroof at x = -1.25
  const mastX = -1.25;
  const mastBaseY = cabTopY + roofThick + 0.002;
  const mastTopY = 6.15;
  const mastHeight = mastTopY - mastBaseY;

  const mastCollar = addMesh(rigGroup, new THREE.CylinderGeometry(0.15, 0.19, 0.14, 8), rigIronMat, 'rig', 'MastDeckCollar', 24);
  mastCollar.position.set(mastX, mastBaseY + 0.07, 0);

  const mastPole = addMesh(
    rigGroup,
    new THREE.CylinderGeometry(0.062, 0.122, mastHeight, 10),
    mastOakMat,
    'rig',
    'TallWoodenMast',
    26
  );
  mastPole.position.set(mastX, mastBaseY + mastHeight / 2, 0);

  const mastCap = addMesh(rigGroup, new THREE.CylinderGeometry(0.082, 0.068, 0.09, 8), rigBrassMat, 'rig', 'MastheadBrassTruck', 24);
  mastCap.position.set(mastX, mastTopY + 0.04, 0);

  // Fluttering Masthead Wind Pennant
  const pennantShape = new THREE.Shape();
  pennantShape.moveTo(0, 0.055);
  pennantShape.lineTo(0.48, 0);
  pennantShape.lineTo(0, -0.055);
  pennantShape.closePath();
  const windPennant = addMesh(rigGroup, new THREE.ShapeGeometry(pennantShape), pennantRedMat, 'rig', 'MastheadWindPennant', 0);
  windPennant.position.set(mastX + 0.05, mastTopY + 0.04, 0);

  // Twin Crosstree Spreaders (y = 4.00, sweeping outward & slightly aft like real cruiser spreaders!)
  const spreaderY = 4.00;
  const spreaderSpanZ = 0.86;
  const spreaderCollar = addMesh(rigGroup, new THREE.CylinderGeometry(0.112, 0.118, 0.12, 8), rigIronMat, 'rig', 'SpreaderMastBracket', 24);
  spreaderCollar.position.set(mastX, spreaderY, 0);

  const spreaderTips: Record<number, THREE.Vector3> = {};
  for (const side of [1, -1] as const) {
    const rootPt = new THREE.Vector3(mastX, spreaderY, side * 0.08);
    const tipPt = new THREE.Vector3(mastX + 0.12, spreaderY + 0.10, side * spreaderSpanZ);
    spreaderTips[side] = tipPt;

    const spr = createRodBetween(rootPt, tipPt, 0.030, 6);
    const sprMesh = addMesh(rigGroup, spr.geo, mastOakMat, 'rig', `MastSpreader_${side > 0 ? 'Port' : 'Stbd'}`, 24);
    sprMesh.position.copy(spr.pos);
    sprMesh.quaternion.copy(spr.quat);

    const tipCap = addMesh(rigGroup, new THREE.SphereGeometry(0.040, 6, 6), rigBrassMat, 'rig', `SpreaderTip_${side > 0 ? 'Port' : 'Stbd'}`, 0);
    tipCap.position.copy(tipPt);
  }

  // Standing Rigging: Upper Shrouds (masthead -> spreader tip -> chainplate), Lower Shrouds, Forestay & Backstay
  const mastheadPt = new THREE.Vector3(mastX, mastTopY - 0.14, 0);
  const spreaderRootPt = new THREE.Vector3(mastX, spreaderY - 0.06, 0);

  for (const side of [1, -1] as const) {
    const chainAft = new THREE.Vector3(mastX + 0.34, sampleHullSection(mastX + 0.34).sheerY + 0.04, side * (sampleHullSection(mastX + 0.34).sheerZ - 0.05));
    const chainFwd = new THREE.Vector3(mastX - 0.16, sampleHullSection(mastX - 0.16).sheerY + 0.04, side * (sampleHullSection(mastX - 0.16).sheerZ - 0.05));

    // Upper shroud (masthead -> spreader tip)
    const u1 = createRodBetween(mastheadPt, spreaderTips[side], 0.013, 5);
    const u1m = addMesh(rigGroup, u1.geo, shroudCableMat, 'rig', `UpperShroudTop_${side > 0 ? 'Port' : 'Stbd'}`, 0);
    u1m.position.copy(u1.pos);
    u1m.quaternion.copy(u1.quat);

    // Upper shroud lower leg (spreader tip -> chainplate)
    const u2 = createRodBetween(spreaderTips[side], chainAft, 0.014, 5);
    const u2m = addMesh(rigGroup, u2.geo, shroudCableMat, 'rig', `UpperShroudLow_${side > 0 ? 'Port' : 'Stbd'}`, 0);
    u2m.position.copy(u2.pos);
    u2m.quaternion.copy(u2.quat);

    // Lower forward shroud (spreader root -> forward chainplate)
    const lowS = createRodBetween(spreaderRootPt, chainFwd, 0.013, 5);
    const lowSm = addMesh(rigGroup, lowS.geo, shroudCableMat, 'rig', `LowerShroud_${side > 0 ? 'Port' : 'Stbd'}`, 0);
    lowSm.position.copy(lowS.pos);
    lowSm.quaternion.copy(lowS.quat);

    // Chainplate deck turnbuckles
    for (const cp of [chainAft, chainFwd]) {
      const tb = addMesh(rigGroup, new THREE.CylinderGeometry(0.024, 0.024, 0.16, 6), rigBrassMat, 'rig', 'ShroudTurnbuckle', 0);
      tb.position.set(cp.x, cp.y + 0.08, cp.z);
    }
  }

  // Forestay (masthead -> bowsprit tip) & Backstay (masthead -> stern transom)
  const forestayTop = new THREE.Vector3(mastX, mastTopY - 0.22, 0);
  const forestayEnd = new THREE.Vector3(-5.48, 1.64, 0);
  const forestay = createRodBetween(forestayTop, forestayEnd, 0.015, 5);
  const forestayMesh = addMesh(rigGroup, forestay.geo, shroudCableMat, 'rig', 'ForestayCable', 0);
  forestayMesh.position.copy(forestay.pos);
  forestayMesh.quaternion.copy(forestay.quat);

  const backstay = createRodBetween(mastheadPt, new THREE.Vector3(sternSec.x, sternSec.sheerY + 0.06, 0), 0.014, 5);
  const backstayMesh = addMesh(rigGroup, backstay.geo, shroudCableMat, 'rig', 'BackstayCable', 0);
  backstayMesh.position.copy(backstay.pos);
  backstayMesh.quaternion.copy(backstay.quat);

  // 4B. Pivoting Wooden Boom & Large Billowing White Mainsail (strictly inside mast/backstay bounds!)
  const boomY = 1.94;
  const boomStart = 0.10;
  const boomLen = 4.34;
  const boomAssembly = new THREE.Group();
  boomAssembly.name = 'PivotingBoomAndMainsail';
  boomAssembly.position.set(mastX, boomY, 0);
  rigGroup.add(boomAssembly);

  const gooseneck = addMesh(boomAssembly, new THREE.BoxGeometry(0.22, 0.14, 0.18), rigIronMat, 'rig', 'BoomGooseneck', 24);
  gooseneck.position.set(0.08, 0, 0);

  const boomSpar = addMesh(
    boomAssembly,
    new THREE.CylinderGeometry(0.068, 0.078, boomLen, 8),
    mastOakMat,
    'rig',
    'WoodenBoomSpar',
    24
  );
  boomSpar.rotation.z = Math.PI / 2;
  boomSpar.position.set(boomStart + boomLen / 2, 0, 0);

  const boomEndCap = addMesh(boomAssembly, new THREE.CylinderGeometry(0.075, 0.075, 0.12, 8), rigBrassMat, 'rig', 'BoomEndFitting', 24);
  boomEndCap.rotation.z = Math.PI / 2;
  boomEndCap.position.set(boomStart + boomLen, 0, 0);

  // Upper Double-Sheave Pulley Block suspended under Boom End (matches Stern Inset!)
  const upperBlock = addMesh(boomAssembly, new THREE.BoxGeometry(0.12, 0.22, 0.10), rigBrassMat, 'rig', 'BoomUpperPulleyBlock', 22);
  upperBlock.position.set(boomStart + boomLen - 0.12, -0.15, 0);
  const boomSheetEye = new THREE.Object3D();
  boomSheetEye.position.set(boomStart + boomLen - 0.12, -0.26, 0);
  boomAssembly.add(boomSheetEye);

  // Boom Vang strut connecting boom forward underside to lower mast
  const vangData = createRodBetween(new THREE.Vector3(1.02, -0.05, 0), new THREE.Vector3(0.06, -0.24, 0), 0.022, 6);
  const vangMesh = addMesh(boomAssembly, vangData.geo, rigIronMat, 'rig', 'BoomVangStrut', 0);
  vangMesh.position.copy(vangData.pos);
  vangMesh.quaternion.copy(vangData.quat);

  // Large White Battened Billowing Mainsail (strictly bounded inside mast luff, boom foot & backstay!)
  const mainSailGeo = createBillowingSailGeometry(
    new THREE.Vector3(0.12, 0.07, 0),
    new THREE.Vector3(boomStart + boomLen - 0.18, 0.07, 0),
    new THREE.Vector3(0.07, mastTopY - boomY - 0.24, 0),
    0.34,
    9,
    12
  );
  const mainSailMesh = addMesh(boomAssembly, mainSailGeo, sailMat, 'rig', 'LargeWhiteMainsail', 0);

  // Wooden Mast Hoops concentric around mastX (x = 0) so they never drift off the mast when boom pivots!
  const hoopCount = 6;
  const hoopSpan = mastTopY - boomY - 0.56;
  for (let h = 0; h < hoopCount; h++) {
    const hy = 0.34 + (h / (hoopCount - 1)) * hoopSpan;
    const hoop = addMesh(boomAssembly, new THREE.TorusGeometry(0.116 - h * 0.007, 0.016, 6, 12), mastOakMat, 'rig', `MastSailHoop_${h}`, 0);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.set(0, hy, 0);
  }

  // 4C. Pivoting Billowing White Jib Sail locked strictly along the Forestay axis (clears bow pulpit!)
  const jibPivot = new THREE.Group();
  jibPivot.name = 'PivotingJibSail';
  jibPivot.position.copy(forestayEnd);
  rigGroup.add(jibPivot);

  const jibHeadLocal = new THREE.Vector3().subVectors(forestayTop, forestayEnd);
  const forestayAxis = jibHeadLocal.clone().normalize();

  const jibGeo = createBillowingSailGeometry(
    jibHeadLocal.clone().multiplyScalar(0.085),
    new THREE.Vector3(3.64, 0.42, 0),
    jibHeadLocal.clone().multiplyScalar(0.97),
    0.24,
    7,
    10
  );
  const jibSailMesh = addMesh(jibPivot, jibGeo, sailMat, 'rig', 'ForwardJibSail', 0);

  // 4D. Mainsheet Traveler Track, Sliding Car & Dynamic Multi-Part Mainsheet Tackle (matches Stern Inset!)
  const travX = 3.24;
  const travY = mainDeckY + 0.18;
  const travWidth = 2.04;

  const travelerTrack = addMesh(rigGroup, new THREE.BoxGeometry(0.10, 0.06, travWidth), rigIronMat, 'rig', 'MainsheetTravelerTrack', 22);
  travelerTrack.position.set(travX, travY, 0);

  for (const side of [1, -1] as const) {
    const travMount = addMesh(rigGroup, new THREE.BoxGeometry(0.16, 0.22, 0.10), rigIronMat, 'rig', `TravelerEndMount_${side > 0 ? 'Port' : 'Stbd'}`, 22);
    travMount.position.set(travX, travY - 0.10, side * (travWidth / 2));
  }

  const travelerCar = new THREE.Group();
  travelerCar.name = 'MainsheetTravelerCar';
  travelerCar.position.set(travX, travY + 0.05, 0);
  rigGroup.add(travelerCar);

  addMesh(travelerCar, new THREE.BoxGeometry(0.14, 0.09, 0.16), rigBrassMat, 'rig', 'TravelerSlideCar', 22);
  const lowerBlock = addMesh(travelerCar, new THREE.BoxGeometry(0.10, 0.16, 0.09), rigBrassMat, 'rig', 'TravelerLowerBlock', 22);
  lowerBlock.position.y = 0.12;
  const travelerSheetEye = new THREE.Object3D();
  travelerSheetEye.position.set(0, 0.20, 0);
  travelerCar.add(travelerSheetEye);

  // 3 taut mainsheet tackle strands updated dynamically in Viewport tick()
  const mainsheetLines: THREE.Mesh[] = [];
  for (let s = 0; s < 3; s++) {
    const lineMesh = addMesh(
      rigGroup,
      new THREE.CylinderGeometry(0.011, 0.011, 1.0, 5),
      mainsheetRopeMat,
      'rig',
      `MainsheetTackleRope_${s}`,
      0
    );
    mainsheetLines.push(lineMesh);
  }

  // =========================================================================
  // MODULE 5: AFT COCKPIT, PASSENGER BENCHES, SHIP'S WHEEL, SEAT & WINCHES
  // =========================================================================
  const cockpitGroup = new THREE.Group();
  cockpitGroup.name = 'AftCockpitAndHelm';
  exportRoot.add(cockpitGroup);
  registerExplodable('cockpit', cockpitGroup, [0.55, 0.55, 0]);

  const cockpitTeakMat = createPartMaterial('cockpit', {
    map: deckTeakTex,
    roughness: 0.72,
    metalness: 0.05,
  });
  const cockpitDarkOakMat = createPartMaterial('cockpit', {
    color: MEDIUM_SAILBOAT_PALETTE.hullOakDark,
    roughness: 0.65,
    metalness: 0.08,
  });
  const cockpitBrassMat = createPartMaterial('cockpit', {
    color: MEDIUM_SAILBOAT_PALETTE.brassGold,
    roughness: 0.28,
    metalness: 0.85,
  });
  const cockpitChromeMat = createPartMaterial('cockpit', {
    color: '#A9B4BE',
    roughness: 0.30,
    metalness: 0.82,
  });
  const seatCharcoalMat = createPartMaterial('cockpit', {
    color: MEDIUM_SAILBOAT_PALETTE.seatCharcoal,
    roughness: 0.66,
    metalness: 0.14,
  });
  const seatIconMat = createPartMaterial('cockpit', {
    map: seatIconTex,
    roughness: 0.66,
    metalness: 0.14,
  });
  const compassMat = createPartMaterial('cockpit', {
    map: compassTex,
    emissiveMap: compassTex,
    emissive: new THREE.Color('#FFE8B5'),
    emissiveIntensity: 0.28,
    roughness: 0.24,
    metalness: 0.12,
  });
  const leverRedMat = createPartMaterial('cockpit', {
    color: '#D6453A',
    roughness: 0.36,
    metalness: 0.12,
  });
  const winchRopeMat = createPartMaterial('cockpit', {
    color: MEDIUM_SAILBOAT_PALETTE.ropeTan,
    roughness: 0.86,
    metalness: 0.02,
  });

  // 5A. Recessed Aft Cockpit Floor & Footwell Coaming Walls (strictly below deck slabs — zero coplanar overlap!)
  const cockpitFloorY = 0.56;
  const cockWallH = underDeckTopY - (cockpitFloorY + 0.002);
  const cockLen = 3.516 - 1.154;
  const cockMidX = (1.154 + 3.516) / 2;
  const cockpitFloor = addMesh(
    cockpitGroup,
    new THREE.BoxGeometry(cockLen, 0.08, (cockpitHalfZ - 0.04) * 2),
    cockpitTeakMat,
    'cockpit',
    'AftCockpitFloor',
    24
  );
  cockpitFloor.position.set(cockMidX, cockpitFloorY - 0.04, 0);

  // Port & Starboard Recessed Cockpit Coaming Risers + Passenger Bench Seating (Seating: 6 Players!)
  for (const side of [1, -1] as const) {
    const wall = addMesh(
      cockpitGroup,
      new THREE.BoxGeometry(cockLen, cockWallH, 0.08),
      cockpitDarkOakMat,
      'cockpit',
      `CockpitCoamingWall_${side > 0 ? 'Port' : 'Stbd'}`,
      24
    );
    wall.position.set(cockMidX, cockpitFloorY + 0.002 + cockWallH / 2, side * cockpitHalfZ);

    // Passenger Wooden Bench Seat + Locker Riser (cleanly stacked with zero intersection!)
    const benchTop = addMesh(
      cockpitGroup,
      new THREE.BoxGeometry(2.20, 0.072, 0.42),
      cockpitTeakMat,
      'cockpit',
      `PassengerBenchSeat_${side > 0 ? 'Port' : 'Stbd'}`,
      22
    );
    benchTop.position.set(2.34, cockpitFloorY + 0.340, side * 0.785);

    const benchFront = addMesh(
      cockpitGroup,
      new THREE.BoxGeometry(2.16, 0.300, 0.06),
      cockpitDarkOakMat,
      'cockpit',
      `PassengerBenchRiser_${side > 0 ? 'Port' : 'Stbd'}`,
      24
    );
    benchFront.position.set(2.34, cockpitFloorY + 0.152, side * 0.59);
  }

  // Aft Cockpit Bulkhead Wall strictly beneath AftSternDeckSlab
  const cockpitAftWall = addMesh(
    cockpitGroup,
    new THREE.BoxGeometry(0.075, cockWallH, (cockpitHalfZ - 0.04) * 2),
    cockpitDarkOakMat,
    'cockpit',
    'CockpitAftBulkhead',
    24
  );
  cockpitAftWall.position.set(3.556, cockpitFloorY + 0.002 + cockWallH / 2, 0);

  // 5B. Wooden Helm Pedestal, Glowing Brass Compass Binnacle & 8-Spoke Wooden Ship's Wheel
  const helmX = 2.08;
  const pedestal = addMesh(
    cockpitGroup,
    new THREE.BoxGeometry(0.32, 0.68, 0.34),
    cockpitDarkOakMat,
    'cockpit',
    'HelmWoodenPedestal',
    22
  );
  pedestal.position.set(helmX, cockpitFloorY + 0.34, 0);

  const binnacleRing = addMesh(
    cockpitGroup,
    new THREE.CylinderGeometry(0.145, 0.16, 0.11, 12),
    cockpitBrassMat,
    'cockpit',
    'BrassCompassBinnacle',
    24
  );
  binnacleRing.position.set(helmX, cockpitFloorY + 0.73, 0);

  const compassDial = addMesh(
    cockpitGroup,
    new THREE.CylinderGeometry(0.125, 0.125, 0.02, 14),
    compassMat,
    'cockpit',
    'CompassDialFace',
    0
  );
  compassDial.position.set(helmX, cockpitFloorY + 0.785, 0);

  // 8-Spoke Wooden Ship's Wheel with Brass Hub & Turned Handgrips (faces aft toward Captain!)
  const steeringWheel = new THREE.Group();
  steeringWheel.name = 'WoodenShipsWheel';
  steeringWheel.position.set(helmX + 0.22, cockpitFloorY + 0.64, 0);
  cockpitGroup.add(steeringWheel);

  const wheelHub = addMesh(steeringWheel, new THREE.CylinderGeometry(0.068, 0.075, 0.18, 10), cockpitBrassMat, 'cockpit', 'ShipWheelBrassHub', 24);
  wheelHub.rotation.z = Math.PI / 2;
  wheelHub.position.x = -0.05;

  const wheelOuterRim = addMesh(steeringWheel, new THREE.TorusGeometry(0.32, 0.028, 8, 20), cockpitDarkOakMat, 'cockpit', 'ShipWheelOuterRim', 28);
  wheelOuterRim.rotation.y = Math.PI / 2;

  const wheelInnerRim = addMesh(steeringWheel, new THREE.TorusGeometry(0.24, 0.016, 6, 16), cockpitBrassMat, 'cockpit', 'ShipWheelBrassRing', 0);
  wheelInnerRim.rotation.y = Math.PI / 2;

  for (let sp = 0; sp < 8; sp++) {
    const a = (sp / 8) * Math.PI * 2;
    const spoke = addMesh(steeringWheel, new THREE.CylinderGeometry(0.015, 0.018, 0.80, 6), cockpitDarkOakMat, 'cockpit', `ShipWheelSpoke_${sp}`, 28);
    spoke.rotation.x = a;
  }

  // 5C. Twin Rigging & Auxiliary Engine Control Levers on Port Coaming (matches Cockpit Inset!)
  const leverBox = addMesh(cockpitGroup, new THREE.BoxGeometry(0.24, 0.14, 0.16), cockpitDarkOakMat, 'cockpit', 'RiggingControlBox', 22);
  leverBox.position.set(2.26, mainDeckY + 0.06, 1.12);

  const riggingLevers = new THREE.Group();
  riggingLevers.name = 'TwinRiggingControlLevers';
  riggingLevers.position.set(2.26, mainDeckY + 0.12, 1.12);
  cockpitGroup.add(riggingLevers);

  for (const lz of [-0.036, 0.036]) {
    const stalk = addMesh(riggingLevers, new THREE.CylinderGeometry(0.012, 0.014, 0.24, 6), cockpitChromeMat, 'cockpit', 'RiggingLeverStalk', 0);
    stalk.position.set(0, 0.11, lz);
    const knob = addMesh(riggingLevers, new THREE.SphereGeometry(0.028, 8, 8), lz > 0 ? leverRedMat : cockpitBrassMat, 'cockpit', 'RiggingLeverKnob', 0);
    knob.position.set(0, 0.23, lz);
  }

  // 5D. Contoured Charcoal Roblox VehicleSeat facing Forward toward the Ship's Wheel
  const seatGroup = new THREE.Group();
  seatGroup.name = 'RobloxVehicleSeat';
  seatGroup.position.set(2.74, cockpitFloorY, 0);
  cockpitGroup.add(seatGroup);

  const seatPedestal = addMesh(seatGroup, new THREE.CylinderGeometry(0.10, 0.16, 0.30, 8), seatCharcoalMat, 'cockpit', 'VehicleSeatPedestal', 24);
  seatPedestal.position.y = 0.15;

  const seatCushion = addMesh(seatGroup, new THREE.BoxGeometry(0.50, 0.11, 0.54), seatCharcoalMat, 'cockpit', 'VehicleSeatCushion', 22);
  seatCushion.position.set(0, 0.34, 0);

  const seatBack = addMesh(seatGroup, new THREE.BoxGeometry(0.11, 0.58, 0.52), seatCharcoalMat, 'cockpit', 'VehicleSeatBackrest', 22);
  seatBack.position.set(0.22, 0.64, 0);
  seatBack.rotation.z = -0.14;

  // White Roblox seat emblem flush on inner backrest face
  const seatIcon = addMesh(seatBack, new THREE.PlaneGeometry(0.24, 0.24), seatIconMat, 'cockpit', 'VehicleSeatIconDecal', 0);
  seatIcon.position.set(-0.058, 0.01, 0);
  seatIcon.rotation.y = -Math.PI / 2;

  for (const side of [1, -1] as const) {
    const bolster = addMesh(seatGroup, new THREE.BoxGeometry(0.42, 0.10, 0.07), seatCharcoalMat, 'cockpit', `SeatBolster_${side > 0 ? 'Port' : 'Stbd'}`, 24);
    bolster.position.set(0.02, 0.42, side * 0.25);
  }

  // 5E. Four Geared Brass/Chrome Rope Winches (2 Port, 2 Starboard on Cockpit Coamings) + Stern Cleats
  const winchDrums: THREE.Group[] = [];
  const winchPositions: Array<[number, number, string]> = [
    [1.62, 1.18, 'PortFwd'],
    [2.86, 1.12, 'PortAft'],
    [1.62, -1.18, 'StbdFwd'],
    [2.86, -1.12, 'StbdAft'],
  ];

  for (const [wx, wz, label] of winchPositions) {
    const wg = new THREE.Group();
    wg.name = `RopeWinch_${label}`;
    wg.position.set(wx, mainDeckY + 0.01, wz);
    cockpitGroup.add(wg);

    const wBase = addMesh(wg, new THREE.CylinderGeometry(0.125, 0.145, 0.06, 10), cockpitDarkOakMat, 'cockpit', `WinchPlinth_${label}`, 24);
    wBase.position.y = 0.03;

    const drum = new THREE.Group();
    drum.position.y = 0.06;
    wg.add(drum);
    winchDrums.push(drum);

    const core = addMesh(drum, new THREE.CylinderGeometry(0.088, 0.095, 0.18, 10), cockpitBrassMat, 'cockpit', `WinchDrum_${label}`, 24);
    core.position.y = 0.09;
    const cap = addMesh(drum, new THREE.CylinderGeometry(0.115, 0.105, 0.035, 10), cockpitChromeMat, 'cockpit', `WinchSelfTailer_${label}`, 24);
    cap.position.y = 0.19;

    // Wound halyard rope turns around drum
    for (let r = 0; r < 3; r++) {
      const turn = addMesh(drum, new THREE.TorusGeometry(0.092, 0.014, 5, 12), winchRopeMat, 'cockpit', `WinchRopeTurn_${label}_${r}`, 0);
      turn.rotation.x = Math.PI / 2;
      turn.position.y = 0.045 + r * 0.038;
    }
  }

  // Stern & Bow Mooring Cleats
  const cleatCoords: Array<[number, number]> = [
    [-3.15, 1],
    [-3.15, -1],
    [3.56, 1],
    [3.56, -1],
  ];
  for (let i = 0; i < cleatCoords.length; i++) {
    const [cx, side] = cleatCoords[i];
    const s = sampleHullSection(cx);
    const cg = new THREE.Group();
    cg.position.set(cx, s.sheerY + 0.055, side * (s.sheerZ - 0.03));
    cockpitGroup.add(cg);

    addMesh(cg, new THREE.BoxGeometry(0.20, 0.03, 0.08), cockpitChromeMat, 'cockpit', `CleatBase_${i}`, 24);
    const horn = addMesh(cg, new THREE.BoxGeometry(0.28, 0.038, 0.05), cockpitChromeMat, 'cockpit', `CleatHorn_${i}`, 24);
    horn.position.y = 0.058;
    for (const px of [-0.05, 0.05]) {
      const post = addMesh(cg, new THREE.BoxGeometry(0.036, 0.048, 0.04), cockpitChromeMat, 'cockpit', `CleatPost_${i}`, 26);
      post.position.set(px, 0.03, 0);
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
    rigExportRoot: rigGroup,
    cabinExportRoot,
    guideGroup,
    pivots: {
      boomAssembly,
      jibPivot,
      forestayAxis,
      mainSailMesh,
      jibSailMesh,
      rudderAssembly,
      propeller: propellerPivot,
      steeringWheel,
      riggingLevers,
      winchDrums,
      slidingHatch,
      cabinRoofRoot: cabinGroup,
      travelerCar,
      boomSheetEye,
      travelerSheetEye,
      mainsheetLines,
      windPennant,
      bowLanternMat,
      mapGlowMat,
      compassMat,
    },
    explodables,
    partMaterials,
    edgeMeshes,
    stats: {
      partCount,
      triangleCount: Math.round(triangleCount),
      seatingCapacity: '6 Players',
      speedRating: '34 SPS',
    },
    dispose,
  };
}
