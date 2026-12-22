import * as THREE from 'three';
import {
  FISHING_BOAT_PALETTE,
  type FishingBoatMeshStats,
  type FishingBoatPartId,
} from './types';

export interface FishingBoatExplodable {
  partId: FishingBoatPartId;
  object: THREE.Object3D;
  restPos: THREE.Vector3;
  explodeDelta: THREE.Vector3;
  guideLine?: THREE.Line;
}

export interface FishingBoatSmokePuff {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  phase: number;
}

export interface FishingBoatPivots {
  propeller: THREE.Group;
  rudderAssembly: THREE.Group;
  steeringWheel: THREE.Group;
  throttleLever: THREE.Group;
  netWinchDrum: THREE.Group;
  rodForward: THREE.Group;
  rodAft: THREE.Group;
  spotlightMat: THREE.MeshStandardMaterial;
  beaconMat: THREE.MeshStandardMaterial;
  sonarMat: THREE.MeshStandardMaterial;
  smokePuffs: FishingBoatSmokePuff[];
}

export interface IronFishingBoatRig {
  root: THREE.Group;
  exportRoot: THREE.Group;
  wheelhouseExportRoot: THREE.Group;
  gearExportRoot: THREE.Group;
  guideGroup: THREE.Group;
  pivots: FishingBoatPivots;
  explodables: FishingBoatExplodable[];
  partMaterials: Record<FishingBoatPartId, THREE.Material[]>;
  edgeMeshes: THREE.LineSegments[];
  stats: FishingBoatMeshStats;
  dispose: () => void;
}

interface HullSection {
  x: number;
  keelY: number;
  wlY: number;
  midY: number;
  sheerY: number;
  keelZ: number;
  wlZ: number;
  midZ: number;
  sheerZ: number;
}

/**
 * Station table along X (-X = Raked Trawler Bow, +X = Square Iron Stern Transom).
 * Captures the raised flared bow sheer, midship drop into the working deck,
 * and wide stern counter with clearance for the submerged brass propeller & rudder.
 */
const HULL_SECTIONS: HullSection[] = [
  { x: -3.45, keelY: 0.48, wlY: 0.56, midY: 1.04, sheerY: 1.50, keelZ: 0.03, wlZ: 0.05, midZ: 0.08, sheerZ: 0.11 },
  { x: -3.05, keelY: 0.14, wlY: 0.45, midY: 0.94, sheerY: 1.42, keelZ: 0.10, wlZ: 0.34, midZ: 0.50, sheerZ: 0.60 },
  { x: -2.40, keelY: 0.02, wlY: 0.44, midY: 0.88, sheerY: 1.32, keelZ: 0.24, wlZ: 0.68, midZ: 0.86, sheerZ: 0.96 },
  { x: -1.65, keelY: 0.00, wlY: 0.44, midY: 0.84, sheerY: 1.24, keelZ: 0.44, wlZ: 0.94, midZ: 1.08, sheerZ: 1.15 },
  { x: -0.80, keelY: 0.00, wlY: 0.44, midY: 0.80, sheerY: 1.14, keelZ: 0.58, wlZ: 1.06, midZ: 1.16, sheerZ: 1.20 },
  { x: 0.05,  keelY: 0.00, wlY: 0.44, midY: 0.76, sheerY: 1.04, keelZ: 0.62, wlZ: 1.08, midZ: 1.16, sheerZ: 1.19 },
  { x: 1.00,  keelY: 0.00, wlY: 0.44, midY: 0.76, sheerY: 1.03, keelZ: 0.62, wlZ: 1.07, midZ: 1.14, sheerZ: 1.17 },
  { x: 1.95,  keelY: 0.03, wlY: 0.44, midY: 0.77, sheerY: 1.05, keelZ: 0.58, wlZ: 1.02, midZ: 1.10, sheerZ: 1.13 },
  { x: 2.65,  keelY: 0.10, wlY: 0.45, midY: 0.79, sheerY: 1.08, keelZ: 0.52, wlZ: 0.96, midZ: 1.04, sheerZ: 1.08 },
  { x: 3.10,  keelY: 0.20, wlY: 0.46, midY: 0.80, sheerY: 1.10, keelZ: 0.46, wlZ: 0.92, midZ: 1.00, sheerZ: 1.04 },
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
        midY: lerp(a.midY, b.midY, t),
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

function createLoftedSectionGeometry(
  profileRings: THREE.Vector3[][],
  reverseWinding = false
): THREE.BufferGeometry {
  const numRings = profileRings.length;
  const ringLen = profileRings[0].length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < numRings; i++) {
    const u = i / Math.max(1, numRings - 1);
    for (let j = 0; j < ringLen; j++) {
      const p = profileRings[i][j];
      positions.push(p.x, p.y, p.z);
      uvs.push(u * 3.0, j / Math.max(1, ringLen - 1));
    }
  }

  for (let i = 0; i < numRings - 1; i++) {
    for (let j = 0; j < ringLen; j++) {
      const jNext = (j + 1) % ringLen;
      const a = i * ringLen + j;
      const b = (i + 1) * ringLen + j;
      const c = (i + 1) * ringLen + jNext;
      const d = i * ringLen + jNext;
      if (reverseWinding) {
        indices.push(a, c, b, a, d, c);
      } else {
        indices.push(a, b, c, a, c, d);
      }
    }
  }

  // Cap start and end rings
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
    uvs.push(0.5, 0.5);

    for (let j = 0; j < ringLen; j++) {
      const p = profileRings[ringIdx][j];
      positions.push(p.x, p.y, p.z);
      uvs.push(j / ringLen, 0.5);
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

/** Procedural riveted iron hull plating texture (weathered steel seams + rivet rows) */
function createRivetedIronTexture(
  baseHex: string,
  seamHex: string,
  rivetHex: string,
  maxAnisotropy: number,
  repeatX = 2.6,
  repeatY = 1.0
): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  // Brushed weathering & subtle rust/salt patches
  for (let i = 0; i < 65; i++) {
    const x = (i * 73) % w;
    const y = (i * 41) % h;
    const bw = 42 + ((i * 19) % 80);
    const bh = 6 + ((i * 11) % 18);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(20,28,36,0.06)';
    ctx.fillRect(x, y, bw, bh);
  }

  // Horizontal plate seam lines
  ctx.strokeStyle = seamHex;
  ctx.lineWidth = 3;
  const seamYs = [4, 128, 250];
  for (const sy of seamYs) {
    ctx.beginPath();
    ctx.moveTo(0, sy);
    ctx.lineTo(w, sy);
    ctx.stroke();
  }

  // Vertical weld panel joints
  ctx.lineWidth = 2.2;
  for (let vx = 128; vx < w; vx += 128) {
    ctx.beginPath();
    ctx.moveTo(vx, 0);
    ctx.lineTo(vx, h);
    ctx.stroke();
  }

  // Rivet rows above & below seams
  const rivetRows = [14, 116, 140, 240];
  for (const ry of rivetRows) {
    for (let rx = 14; rx < w; rx += 22) {
      ctx.fillStyle = 'rgba(18, 24, 30, 0.42)';
      ctx.beginPath();
      ctx.arc(rx + 1, ry + 1.2, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = rivetHex;
      ctx.beginPath();
      ctx.arc(rx, ry, 2.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.beginPath();
      ctx.arc(rx - 0.8, ry - 0.8, 1.1, 0, Math.PI * 2);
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

/** Procedural industrial diamond-plate iron deck texture */
function createIronDeckTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = FISHING_BOAT_PALETTE.deckIron;
  ctx.fillRect(0, 0, size, size);

  // Plate panel borders
  ctx.strokeStyle = '#5D666F';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, size - 4, size - 4);
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  // Subtle tread hatches
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  for (let y = 16; y < size; y += 24) {
    for (let x = 16; x < size; x += 24) {
      ctx.fillRect(x, y, 7, 2.5);
      ctx.fillRect(x + 9, y + 8, 2.5, 7);
    }
  }

  // Corner deck rivets
  ctx.fillStyle = '#4B535B';
  for (const rx of [12, 116, 140, 244]) {
    for (const ry of [12, 116, 140, 244]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.2, 1.8);
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

/** Procedural glowing green Sonar Fish-Finder display texture */
function createSonarScreenTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 192;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#091E14';
  ctx.fillRect(0, 0, w, h);

  // Subtle CRT grid
  ctx.strokeStyle = 'rgba(52, 232, 120, 0.22)';
  ctx.lineWidth = 1.5;
  for (let x = 32; x < w; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 32; y < h; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Seabed contour profile
  ctx.fillStyle = 'rgba(34, 197, 94, 0.35)';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, 142);
  ctx.lineTo(48, 134);
  ctx.lineTo(96, 150);
  ctx.lineTo(156, 126);
  ctx.lineTo(208, 136);
  ctx.lineTo(w, 122);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#4ADE80';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(0, 142);
  ctx.lineTo(48, 134);
  ctx.lineTo(96, 150);
  ctx.lineTo(156, 126);
  ctx.lineTo(208, 136);
  ctx.lineTo(w, 122);
  ctx.stroke();

  // Glowing fish blip arches
  const blips: Array<[number, number, number]> = [
    [62, 66, 14],
    [118, 86, 18],
    [164, 58, 12],
    [192, 92, 15],
    [88, 108, 10],
  ];
  for (const [bx, by, r] of blips) {
    ctx.strokeStyle = '#86EFAC';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(bx, by + r * 0.5, r, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    ctx.fillStyle = '#DCFCE7';
    ctx.beginPath();
    ctx.arc(bx, by, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Depth readout
  ctx.fillStyle = '#86EFAC';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('DEPTH 24m', 12, 24);
  ctx.fillText('FISH: 5', 164, 24);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

/** Procedural circular helm dial texture */
function createGaugeTexture(label: string, needleAngle: number, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.fillStyle = '#F2EFE6';
  ctx.beginPath();
  ctx.arc(c, c, 58, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#2B3540';
  ctx.lineWidth = 6;
  ctx.stroke();

  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * 0.78 + (i / 8) * Math.PI * 1.44;
    ctx.strokeStyle = i >= 7 ? '#C94438' : '#26323D';
    ctx.lineWidth = i % 2 === 0 ? 3.2 : 1.8;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * 38, c + Math.sin(a) * 38);
    ctx.lineTo(c + Math.cos(a) * 48, c + Math.sin(a) * 48);
    ctx.stroke();
  }

  ctx.fillStyle = '#4B5866';
  ctx.font = 'bold 15px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(label, c, c + 28);

  ctx.strokeStyle = '#C94438';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(c, c);
  ctx.lineTo(c + Math.cos(needleAngle) * 36, c + Math.sin(needleAngle) * 36);
  ctx.stroke();

  ctx.fillStyle = '#222A32';
  ctx.beginPath();
  ctx.arc(c, c, 6, 0, Math.PI * 2);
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

  ctx.fillStyle = FISHING_BOAT_PALETTE.seatCharcoal;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#E5EBF2';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(46, 36);
  ctx.lineTo(46, 74);
  ctx.lineTo(80, 74);
  ctx.lineTo(86, 94);
  ctx.stroke();

  ctx.fillStyle = '#E5EBF2';
  ctx.beginPath();
  ctx.arc(46, 26, 7, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

/** Procedural slatted pine tackle crate texture */
function createTackleCrateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = FISHING_BOAT_PALETTE.crateOak;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#6A4C2C';
  ctx.lineWidth = 4;
  for (let y = 64; y < size; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  ctx.strokeStyle = '#5E4225';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, size - 14, size - 14);

  ctx.fillStyle = '#4B341E';
  ctx.font = 'bold 28px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TACKLE', size / 2, size / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

export function buildIronFishingBoatRig(maxAnisotropy = 4): IronFishingBoatRig {
  const root = new THREE.Group();
  root.name = 'SmallFishingBoatIronRoot';

  // Elevated so the submerged keel skeg & rudder (-0.36 local) rest at world y = +0.16 (zero floor clipping!)
  const exportRoot = new THREE.Group();
  exportRoot.name = 'SmallFishingBoatIronWatercraft';
  exportRoot.position.set(0, 0.52, 0);
  root.add(exportRoot);

  const guideGroup = new THREE.Group();
  guideGroup.name = 'FishingBoatExplodeGuides';
  root.add(guideGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const edgeMeshes: THREE.LineSegments[] = [];
  const explodables: FishingBoatExplodable[] = [];
  const partMaterials: Record<FishingBoatPartId, THREE.Material[]> = {
    hull: [],
    wheelhouse: [],
    propulsion: [],
    helm: [],
    fishingGear: [],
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
    color: 0x222c36,
    transparent: true,
    opacity: 0.44,
  });
  disposables.push(edgeLineMat);

  const guideLineMat = new THREE.LineDashedMaterial({
    color: 0x1e4e79,
    dashSize: 0.14,
    gapSize: 0.08,
    transparent: true,
    opacity: 0.55,
  });
  disposables.push(guideLineMat);

  // Shared procedural textures
  const ironHullTex = trackTex(
    createRivetedIronTexture(FISHING_BOAT_PALETTE.hullIron, '#4A535C', '#9BA5AE', maxAnisotropy, 2.8, 1.0)
  );
  const redLowerTex = trackTex(
    createRivetedIronTexture(FISHING_BOAT_PALETTE.lowerHullRed, '#532422', '#95514D', maxAnisotropy, 2.8, 1.0)
  );
  const cabinIronTex = trackTex(
    createRivetedIronTexture(FISHING_BOAT_PALETTE.cabinGrey, '#525C66', '#A7B0B9', maxAnisotropy, 1.5, 1.2)
  );
  const deckPlateTex = trackTex(createIronDeckTexture(maxAnisotropy));
  const sonarTex = trackTex(createSonarScreenTexture(maxAnisotropy));
  const rpmGaugeTex = trackTex(createGaugeTexture('RPM', -0.75, maxAnisotropy));
  const speedGaugeTex = trackTex(createGaugeTexture('SPS', -1.4, maxAnisotropy));
  const seatIconTex = trackTex(createSeatIconTexture(maxAnisotropy));
  const tackleCrateTex = trackTex(createTackleCrateTexture(maxAnisotropy));

  const createPartMaterial = (
    partId: FishingBoatPartId,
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
    partId: FishingBoatPartId,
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
    partId: FishingBoatPartId,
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
  // MODULE 1: RIVETED IRON HULL, DARK RED LOWER HULL, BOW LOCKER & FISH HOLD
  // =========================================================================
  const hullGroup = new THREE.Group();
  hullGroup.name = 'RivetedIronHull';
  exportRoot.add(hullGroup);
  registerExplodable('hull', hullGroup, [0, -0.34, 0]);

  const hullIronMat = createPartMaterial('hull', {
    map: ironHullTex,
    roughness: 0.56,
    metalness: 0.42,
  });
  const hullDarkIronMat = createPartMaterial('hull', {
    color: FISHING_BOAT_PALETTE.hullIronDark,
    roughness: 0.52,
    metalness: 0.55,
  });
  const lowerRedMat = createPartMaterial('hull', {
    map: redLowerTex,
    roughness: 0.66,
    metalness: 0.24,
  });
  const stripeRedMat = createPartMaterial('hull', {
    color: FISHING_BOAT_PALETTE.waterlineRed,
    roughness: 0.58,
    metalness: 0.28,
  });
  const deckIronMat = createPartMaterial('hull', {
    map: deckPlateTex,
    roughness: 0.62,
    metalness: 0.36,
  });
  const anchorIronMat = createPartMaterial('hull', {
    color: '#464F57',
    roughness: 0.44,
    metalness: 0.68,
  });
  const bowRopeMat = createPartMaterial('hull', {
    color: FISHING_BOAT_PALETTE.ropeTan,
    roughness: 0.88,
    metalness: 0.02,
  });
  const fishHoldWellMat = createPartMaterial('hull', {
    color: '#343D45',
    roughness: 0.78,
    metalness: 0.3,
  });

  // 1A. Lofted 3-tier riveted hull sides (Lower Dark Red + Waterline Red Stripe + Riveted Upper Iron)
  const hullThick = 0.09;
  for (const side of [1, -1] as const) {
    const rev = side === -1;

    // Tier 1: Dark Red Lower Hull (keel -> waterline)
    const lowerRings: THREE.Vector3[][] = HULL_SECTIONS.map((s) => [
      new THREE.Vector3(s.x, s.keelY, side * s.keelZ),
      new THREE.Vector3(s.x, s.wlY, side * s.wlZ),
      new THREE.Vector3(s.x, s.wlY, side * Math.max(0.01, s.wlZ - hullThick)),
      new THREE.Vector3(s.x, s.keelY + 0.04, side * Math.max(0.01, s.keelZ - hullThick * 0.6)),
    ]);
    addMesh(
      hullGroup,
      createLoftedSectionGeometry(lowerRings, rev),
      lowerRedMat,
      'hull',
      `LowerRedHull_${side > 0 ? 'Port' : 'Stbd'}`,
      28
    );

    // Tier 2: Crisp Dark Red Waterline Stripe (wlY -> wlY + 0.11)
    const stripeRings: THREE.Vector3[][] = HULL_SECTIONS.map((s) => {
      const y0 = s.wlY - 0.01;
      const y1 = s.wlY + 0.11;
      const t1 = 0.24;
      const z1 = lerp(s.wlZ, s.midZ, t1) + 0.012;
      return [
        new THREE.Vector3(s.x, y0, side * (s.wlZ + 0.01)),
        new THREE.Vector3(s.x, y1, side * z1),
        new THREE.Vector3(s.x, y1, side * Math.max(0.01, z1 - hullThick)),
        new THREE.Vector3(s.x, y0, side * Math.max(0.01, s.wlZ - hullThick)),
      ];
    });
    addMesh(
      hullGroup,
      createLoftedSectionGeometry(stripeRings, rev),
      stripeRedMat,
      'hull',
      `RedWaterlineStripe_${side > 0 ? 'Port' : 'Stbd'}`,
      28
    );

    // Tier 3: Riveted Iron Mid Hull (wlY + 0.10 -> midY)
    const midRings: THREE.Vector3[][] = HULL_SECTIONS.map((s) => {
      const y0 = s.wlY + 0.10;
      const z0 = lerp(s.wlZ, s.midZ, 0.24);
      return [
        new THREE.Vector3(s.x, y0, side * z0),
        new THREE.Vector3(s.x, s.midY, side * s.midZ),
        new THREE.Vector3(s.x, s.midY, side * Math.max(0.01, s.midZ - hullThick)),
        new THREE.Vector3(s.x, y0, side * Math.max(0.01, z0 - hullThick)),
      ];
    });
    addMesh(
      hullGroup,
      createLoftedSectionGeometry(midRings, rev),
      hullIronMat,
      'hull',
      `IronMidHull_${side > 0 ? 'Port' : 'Stbd'}`,
      28
    );

    // Tier 4: Riveted Iron Upper Bulwark (midY -> sheerY)
    const upperRings: THREE.Vector3[][] = HULL_SECTIONS.map((s) => [
      new THREE.Vector3(s.x, s.midY - 0.01, side * (s.midZ + 0.008)),
      new THREE.Vector3(s.x, s.sheerY, side * s.sheerZ),
      new THREE.Vector3(s.x, s.sheerY, side * Math.max(0.01, s.sheerZ - hullThick)),
      new THREE.Vector3(s.x, s.midY - 0.01, side * Math.max(0.01, s.midZ - hullThick)),
    ]);
    addMesh(
      hullGroup,
      createLoftedSectionGeometry(upperRings, rev),
      hullIronMat,
      'hull',
      `IronBulwark_${side > 0 ? 'Port' : 'Stbd'}`,
      28
    );

    // Heavy protruding Rub-Rail Strake along mid-upper hull
    const rubRings: THREE.Vector3[][] = HULL_SECTIONS.map((s) => {
      const ry = lerp(s.midY, s.sheerY, 0.45);
      const rz = lerp(s.midZ, s.sheerZ, 0.45);
      return [
        new THREE.Vector3(s.x, ry - 0.038, side * (rz + 0.042)),
        new THREE.Vector3(s.x, ry + 0.038, side * (rz + 0.042)),
        new THREE.Vector3(s.x, ry + 0.038, side * (rz - 0.02)),
        new THREE.Vector3(s.x, ry - 0.038, side * (rz - 0.02)),
      ];
    });
    addMesh(
      hullGroup,
      createLoftedSectionGeometry(rubRings, rev),
      hullDarkIronMat,
      'hull',
      `IronRubRail_${side > 0 ? 'Port' : 'Stbd'}`,
      26
    );

    // Beveled Top Gunwale Cap
    const capRings: THREE.Vector3[][] = HULL_SECTIONS.map((s) => [
      new THREE.Vector3(s.x, s.sheerY - 0.02, side * (s.sheerZ + 0.048)),
      new THREE.Vector3(s.x, s.sheerY + 0.055, side * (s.sheerZ + 0.048)),
      new THREE.Vector3(s.x, s.sheerY + 0.055, side * Math.max(0.0, s.sheerZ - hullThick - 0.02)),
      new THREE.Vector3(s.x, s.sheerY - 0.02, side * Math.max(0.0, s.sheerZ - hullThick - 0.02)),
    ]);
    addMesh(
      hullGroup,
      createLoftedSectionGeometry(capRings, rev),
      hullDarkIronMat,
      'hull',
      `IronGunwaleCap_${side > 0 ? 'Port' : 'Stbd'}`,
      24
    );
  }

  // 1B. Solid Bottom Hull Belly (verified outward normals pointing -Y below keel!) & Keel Skeg
  const bottomRings: THREE.Vector3[][] = HULL_SECTIONS.map((s) => [
    new THREE.Vector3(s.x, s.keelY + 0.09, s.keelZ + 0.02),
    new THREE.Vector3(s.x, s.keelY, s.keelZ + 0.01),
    new THREE.Vector3(s.x, s.keelY - 0.035, 0),
    new THREE.Vector3(s.x, s.keelY, -(s.keelZ + 0.01)),
    new THREE.Vector3(s.x, s.keelY + 0.09, -(s.keelZ + 0.02)),
    new THREE.Vector3(s.x, s.keelY + 0.07, 0),
  ]);
  addMesh(hullGroup, createLoftedSectionGeometry(bottomRings, true), lowerRedMat, 'hull', 'BottomHullSkin', 30);

  // Submerged Dark-Red Keel Skeg Bar + Lower Rudder Shoe running under propeller to stern rudder
  const skegShape = new THREE.Shape();
  skegShape.moveTo(-2.45, 0.06);
  skegShape.lineTo(2.50, 0.14);
  skegShape.lineTo(2.44, -0.26);
  skegShape.lineTo(3.16, -0.34);
  skegShape.lineTo(3.16, -0.40);
  skegShape.lineTo(1.70, -0.28);
  skegShape.lineTo(-2.15, -0.09);
  skegShape.closePath();
  const skegGeo = new THREE.ExtrudeGeometry(skegShape, { depth: 0.14, bevelEnabled: false });
  skegGeo.translate(0, 0, -0.07);
  addMesh(hullGroup, skegGeo, lowerRedMat, 'hull', 'KeelSkeg', 24);

  // Raked Bow Stem Post + Solid Bow Prow Wedge sealing Port & Starboard hull strakes
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.95, 0.12, 0),
    new THREE.Vector3(-3.32, 0.44, 0),
    new THREE.Vector3(-3.46, 0.96, 0),
    new THREE.Vector3(-3.49, 1.56, 0),
  ]);
  addMesh(
    hullGroup,
    new THREE.TubeGeometry(stemCurve, 12, 0.088, 6, false),
    hullDarkIronMat,
    'hull',
    'BowStemPost',
    24
  );

  // Flat Riveted Iron Stern Transom (full hull contour: lower red + waterline stripe + upper riveted iron)
  const sternSec = HULL_SECTIONS[HULL_SECTIONS.length - 1];
  const transomLowerShape = new THREE.Shape();
  transomLowerShape.moveTo(-sternSec.keelZ - 0.01, sternSec.keelY);
  transomLowerShape.lineTo(sternSec.keelZ + 0.01, sternSec.keelY);
  transomLowerShape.lineTo(sternSec.wlZ + 0.01, sternSec.wlY);
  transomLowerShape.lineTo(-(sternSec.wlZ + 0.01), sternSec.wlY);
  transomLowerShape.closePath();
  const transomLowerGeo = new THREE.ExtrudeGeometry(transomLowerShape, { depth: 0.12, bevelEnabled: false });
  transomLowerGeo.rotateY(Math.PI / 2);
  transomLowerGeo.translate(sternSec.x - 0.11, 0, 0);
  addMesh(hullGroup, transomLowerGeo, lowerRedMat, 'hull', 'SternTransomLower', 24);

  const transomStripeZ = lerp(sternSec.wlZ, sternSec.midZ, 0.24) + 0.012;
  const transomStripeShape = new THREE.Shape();
  transomStripeShape.moveTo(-(sternSec.wlZ + 0.01), sternSec.wlY - 0.005);
  transomStripeShape.lineTo(sternSec.wlZ + 0.01, sternSec.wlY - 0.005);
  transomStripeShape.lineTo(transomStripeZ, sternSec.wlY + 0.11);
  transomStripeShape.lineTo(-transomStripeZ, sternSec.wlY + 0.11);
  transomStripeShape.closePath();
  const transomStripeGeo = new THREE.ExtrudeGeometry(transomStripeShape, { depth: 0.12, bevelEnabled: false });
  transomStripeGeo.rotateY(Math.PI / 2);
  transomStripeGeo.translate(sternSec.x - 0.11, 0, 0);
  addMesh(hullGroup, transomStripeGeo, stripeRedMat, 'hull', 'SternTransomStripe', 24);

  const transomUpperShape = new THREE.Shape();
  transomUpperShape.moveTo(-transomStripeZ, sternSec.wlY + 0.105);
  transomUpperShape.lineTo(transomStripeZ, sternSec.wlY + 0.105);
  transomUpperShape.lineTo(sternSec.midZ + 0.008, sternSec.midY);
  transomUpperShape.lineTo(sternSec.sheerZ + 0.004, sternSec.sheerY);
  transomUpperShape.lineTo(-(sternSec.sheerZ + 0.004), sternSec.sheerY);
  transomUpperShape.lineTo(-(sternSec.midZ + 0.008), sternSec.midY);
  transomUpperShape.closePath();
  const transomUpperGeo = new THREE.ExtrudeGeometry(transomUpperShape, { depth: 0.12, bevelEnabled: false });
  transomUpperGeo.rotateY(Math.PI / 2);
  transomUpperGeo.translate(sternSec.x - 0.11, 0, 0);
  addMesh(hullGroup, transomUpperGeo, hullIronMat, 'hull', 'SternTransomUpper', 24);

  const sternCap = addMesh(
    hullGroup,
    new THREE.BoxGeometry(0.16, 0.08, sternSec.sheerZ * 2 + 0.10),
    hullDarkIronMat,
    'hull',
    'SternGunwaleCap',
    22
  );
  sternCap.position.set(sternSec.x - 0.04, sternSec.sheerY + 0.02, 0);

  // 1C. Main Diamond-Plate Iron Work Deck (exact inner hull width at deckY = 0.62, zero poke-through or gaps!)
  const deckY = 0.62;
  const holdX0 = 0.34;
  const holdX1 = 1.44;
  const holdHalfZ = 0.44;

  const hullInnerHalfWidthAt = (x: number, y: number): number => {
    const s = sampleHullSection(x);
    let outerZ = s.midZ;
    if (y <= s.wlY) {
      const t = THREE.MathUtils.clamp((y - s.keelY) / Math.max(0.01, s.wlY - s.keelY), 0, 1);
      outerZ = lerp(s.keelZ, s.wlZ, t);
    } else if (y <= s.midY) {
      const t = THREE.MathUtils.clamp((y - s.wlY) / Math.max(0.01, s.midY - s.wlY), 0, 1);
      outerZ = lerp(s.wlZ, s.midZ, t);
    } else {
      const t = THREE.MathUtils.clamp((y - s.midY) / Math.max(0.01, s.sheerY - s.midY), 0, 1);
      outerZ = lerp(s.midZ, s.sheerZ, t);
    }
    return Math.max(0.04, outerZ - hullThick * 0.45);
  };

  // Forward cockpit & wheelhouse deck slab (-1.78 .. holdX0)
  const deckRingsFwd: THREE.Vector3[][] = [];
  for (const x of [-1.78, -1.50, -0.80, 0.05, holdX0]) {
    const hw = hullInnerHalfWidthAt(x, deckY);
    deckRingsFwd.push([
      new THREE.Vector3(x, deckY, hw),
      new THREE.Vector3(x, deckY, -hw),
      new THREE.Vector3(x, deckY - 0.08, -hw * 0.94),
      new THREE.Vector3(x, deckY - 0.08, hw * 0.94),
    ]);
  }
  addMesh(hullGroup, createLoftedSectionGeometry(deckRingsFwd, false), deckIronMat, 'hull', 'ForwardDeckSlab', 28);

  // Aft rear work deck slab (holdX1 .. 3.04)
  const deckRingsAft: THREE.Vector3[][] = [];
  for (const x of [holdX1, 2.0, 2.65, 3.02]) {
    const hw = hullInnerHalfWidthAt(x, deckY);
    deckRingsAft.push([
      new THREE.Vector3(x, deckY, hw),
      new THREE.Vector3(x, deckY, -hw),
      new THREE.Vector3(x, deckY - 0.08, -hw * 0.94),
      new THREE.Vector3(x, deckY - 0.08, hw * 0.94),
    ]);
  }
  addMesh(hullGroup, createLoftedSectionGeometry(deckRingsAft, false), deckIronMat, 'hull', 'RearWorkDeckSlab', 28);

  // Side deck walkways flanking the Central Fish Hold (port & starboard)
  for (const side of [1, -1] as const) {
    const sideDeck = addMesh(
      hullGroup,
      new THREE.BoxGeometry(holdX1 - holdX0 + 0.02, 0.08, 0.62),
      deckIronMat,
      'hull',
      `FishHoldWalkway_${side > 0 ? 'Port' : 'Stbd'}`,
      26
    );
    sideDeck.position.set((holdX0 + holdX1) / 2, deckY - 0.04, side * (holdHalfZ + 0.31));
  }

  // Central Fish Hold Recessed Well, Coaming Frame & Slatted Grate Bars
  const holdCenterX = (holdX0 + holdX1) / 2;
  const holdLen = holdX1 - holdX0;
  const holdWidth = holdHalfZ * 2;
  const holdFloor = addMesh(
    hullGroup,
    new THREE.BoxGeometry(holdLen + 0.04, 0.06, holdWidth + 0.04),
    fishHoldWellMat,
    'hull',
    'FishHoldFloor',
    26
  );
  holdFloor.position.set(holdCenterX, deckY - 0.36, 0);

  // 4 Recessed interior walls of fish hold
  for (const side of [1, -1] as const) {
    const sideWall = addMesh(
      hullGroup,
      new THREE.BoxGeometry(holdLen, 0.36, 0.05),
      fishHoldWellMat,
      'hull',
      `FishHoldWall_${side > 0 ? 'Port' : 'Stbd'}`,
      28
    );
    sideWall.position.set(holdCenterX, deckY - 0.18, side * (holdHalfZ - 0.01));
  }
  for (const endX of [holdX0 + 0.01, holdX1 - 0.01]) {
    const endWall = addMesh(
      hullGroup,
      new THREE.BoxGeometry(0.05, 0.36, holdWidth),
      fishHoldWellMat,
      'hull',
      'FishHoldEndWall',
      28
    );
    endWall.position.set(endX, deckY - 0.18, 0);
  }

  // Raised steel coaming rim around fish hold
  for (const side of [1, -1] as const) {
    const rim = addMesh(
      hullGroup,
      new THREE.BoxGeometry(holdLen + 0.1, 0.07, 0.06),
      hullDarkIronMat,
      'hull',
      `FishHoldRim_${side > 0 ? 'Port' : 'Stbd'}`,
      22
    );
    rim.position.set(holdCenterX, deckY + 0.03, side * (holdHalfZ + 0.02));
  }
  for (const endX of [holdX0 - 0.02, holdX1 + 0.02]) {
    const rim = addMesh(
      hullGroup,
      new THREE.BoxGeometry(0.06, 0.07, holdWidth + 0.08),
      hullDarkIronMat,
      'hull',
      'FishHoldEndRim',
      22
    );
    rim.position.set(endX, deckY + 0.03, 0);
  }

  // Slatted Iron Hold Grating (7 transverse bars + handle)
  for (let i = 0; i < 7; i++) {
    const gx = holdX0 + 0.10 + (i / 6) * (holdLen - 0.20);
    const slat = addMesh(
      hullGroup,
      new THREE.BoxGeometry(0.07, 0.03, holdWidth - 0.06),
      hullDarkIronMat,
      'hull',
      `FishHoldGrate_${i}`,
      26
    );
    slat.position.set(gx, deckY + 0.025, 0);
  }

  // 1D. Internal Iron Bulwark Stanchion Ribs (5 per side along open deck)
  for (const ribX of [-2.25, -0.05, 0.72, 1.55, 2.38]) {
    const s = sampleHullSection(ribX);
    const ribTop = s.sheerY - 0.02;
    const ribBot = ribX < -1.7 ? 0.92 : deckY;
    const ribH = Math.max(0.24, ribTop - ribBot);
    for (const side of [1, -1] as const) {
      const rib = addMesh(
        hullGroup,
        new THREE.BoxGeometry(0.07, ribH, 0.09),
        hullDarkIronMat,
        'hull',
        `BulwarkRib_${side > 0 ? 'Port' : 'Stbd'}`,
        26
      );
      rib.position.set(ribX, ribBot + ribH / 2, side * (s.sheerZ - 0.11));
    }
  }

  // 1E. Raised Triangular Bow Anchor Locker Deck + Anchor + Rope Coil + Mooring Cleats
  const bowDeckY = 0.94;
  const bowRings: THREE.Vector3[][] = [];
  for (const x of [-3.42, -3.02, -2.40, -1.62]) {
    const hw = hullInnerHalfWidthAt(x, bowDeckY);
    bowRings.push([
      new THREE.Vector3(x, bowDeckY, hw),
      new THREE.Vector3(x, bowDeckY, -hw),
      new THREE.Vector3(x, bowDeckY - 0.07, -hw * 0.92),
      new THREE.Vector3(x, bowDeckY - 0.07, hw * 0.92),
    ]);
  }
  addMesh(hullGroup, createLoftedSectionGeometry(bowRings, false), deckIronMat, 'hull', 'BowAnchorLockerDeck', 26);

  // Bow locker vertical bulkhead wall (x = -1.64, flush with wheelhouse front)
  const bowBulkhead = addMesh(
    hullGroup,
    new THREE.BoxGeometry(0.08, bowDeckY - deckY + 0.04, hullInnerHalfWidthAt(-1.64, deckY) * 2),
    hullDarkIronMat,
    'hull',
    'BowLockerBulkhead',
    26
  );
  bowBulkhead.position.set(-1.64, (bowDeckY + deckY) / 2, 0);

  // Heavy Forged Iron Anchor resting on Bow Foredeck
  const anchorGroup = new THREE.Group();
  anchorGroup.name = 'BowIronAnchor';
  anchorGroup.position.set(-2.62, bowDeckY + 0.05, -0.02);
  hullGroup.add(anchorGroup);

  const anchorShank = addMesh(
    anchorGroup,
    new THREE.BoxGeometry(0.66, 0.06, 0.07),
    anchorIronMat,
    'hull',
    'AnchorShank',
    24
  );
  anchorShank.position.set(0, 0, 0);

  const anchorStock = addMesh(
    anchorGroup,
    new THREE.BoxGeometry(0.06, 0.06, 0.42),
    anchorIronMat,
    'hull',
    'AnchorStock',
    24
  );
  anchorStock.position.set(-0.22, 0.02, 0);

  const anchorRing = addMesh(
    anchorGroup,
    new THREE.TorusGeometry(0.075, 0.022, 6, 12),
    anchorIronMat,
    'hull',
    'AnchorRing',
    0
  );
  anchorRing.rotation.x = Math.PI / 2;
  anchorRing.position.set(-0.37, 0.01, 0);

  const flukeArc = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.08, 0.01, -0.34),
    new THREE.Vector3(0.32, 0.01, -0.18),
    new THREE.Vector3(0.36, 0.01, 0),
    new THREE.Vector3(0.32, 0.01, 0.18),
    new THREE.Vector3(0.08, 0.01, 0.34),
  ]);
  addMesh(anchorGroup, new THREE.TubeGeometry(flukeArc, 14, 0.032, 6, false), anchorIronMat, 'hull', 'AnchorArms', 28);

  for (const side of [1, -1] as const) {
    const flukeTip = addMesh(
      anchorGroup,
      new THREE.ConeGeometry(0.065, 0.14, 4),
      anchorIronMat,
      'hull',
      `AnchorFluke_${side > 0 ? 'Port' : 'Stbd'}`,
      20
    );
    flukeTip.rotation.z = Math.PI / 2;
    flukeTip.rotation.y = side * 0.4;
    flukeTip.position.set(0.04, 0.01, side * 0.36);
  }

  // Coiled Bow Rope on Port side of Bow Locker
  for (let r = 0; r < 4; r++) {
    const coil = addMesh(
      hullGroup,
      new THREE.TorusGeometry(0.08 + r * 0.044, 0.024, 6, 14),
      bowRopeMat,
      'hull',
      `BowRopeCoil_${r}`,
      0
    );
    coil.rotation.x = Math.PI / 2;
    coil.position.set(-2.12, bowDeckY + 0.028 + (r === 0 ? 0.02 : 0), 0.34);
  }

  // Twin Bow, Midship & Stern Iron Mooring Cleats
  const cleatSpots: Array<[number, number]> = [
    [-2.45, 1],
    [-2.45, -1],
    [0.25, 1],
    [2.82, 1],
    [2.82, -1],
  ];
  for (let i = 0; i < cleatSpots.length; i++) {
    const [cx, side] = cleatSpots[i];
    const s = sampleHullSection(cx);
    const cg = new THREE.Group();
    cg.position.set(cx, s.sheerY + 0.055, side * (s.sheerZ - 0.02));
    hullGroup.add(cg);

    addMesh(cg, new THREE.BoxGeometry(0.18, 0.03, 0.08), anchorIronMat, 'hull', `CleatBase_${i}`, 24);
    const horn = addMesh(cg, new THREE.BoxGeometry(0.24, 0.036, 0.05), anchorIronMat, 'hull', `CleatHorn_${i}`, 24);
    horn.position.y = 0.055;
    for (const px of [-0.045, 0.045]) {
      const post = addMesh(cg, new THREE.BoxGeometry(0.035, 0.045, 0.04), anchorIronMat, 'hull', `CleatPost_${i}`, 26);
      post.position.set(px, 0.03, 0);
    }
  }

  // =========================================================================
  // MODULE 2: COMPACT IRON WHEELHOUSE, SHORT MAST, SPOTLIGHT, EXHAUST & BUOY
  // =========================================================================
  const wheelhouseGroup = new THREE.Group();
  wheelhouseGroup.name = 'CompactWheelhouse';
  exportRoot.add(wheelhouseGroup);
  registerExplodable('wheelhouse', wheelhouseGroup, [0, 1.05, 0]);

  const cabinIronMat = createPartMaterial('wheelhouse', {
    map: cabinIronTex,
    roughness: 0.54,
    metalness: 0.42,
  });
  const cabinTrimMat = createPartMaterial('wheelhouse', {
    color: FISHING_BOAT_PALETTE.hullIronDark,
    roughness: 0.48,
    metalness: 0.56,
  });
  const glassMat = createPartMaterial('wheelhouse', {
    color: FISHING_BOAT_PALETTE.windowGlass,
    roughness: 0.14,
    metalness: 0.65,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  glassMat.userData.isGlass = true;
  const spotlightBrassMat = createPartMaterial('wheelhouse', {
    color: FISHING_BOAT_PALETTE.brassGold,
    roughness: 0.3,
    metalness: 0.8,
  });
  const spotlightMat = createPartMaterial('wheelhouse', {
    color: FISHING_BOAT_PALETTE.spotlightGlow,
    emissive: new THREE.Color('#FFD25A'),
    emissiveIntensity: 0.85,
    roughness: 0.2,
    metalness: 0.1,
  });
  const beaconMat = createPartMaterial('wheelhouse', {
    color: '#FFE066',
    emissive: new THREE.Color('#FFAA22'),
    emissiveIntensity: 0.9,
    roughness: 0.22,
    metalness: 0.08,
  });
  const buoyOrangeMat = createPartMaterial('wheelhouse', {
    color: FISHING_BOAT_PALETTE.buoyOrange,
    roughness: 0.62,
    metalness: 0.04,
  });
  const buoyWhiteMat = createPartMaterial('wheelhouse', {
    color: FISHING_BOAT_PALETTE.coolerWhite,
    roughness: 0.64,
    metalness: 0.04,
  });

  // Wheelhouse coordinates: x: -1.64 .. -0.18, z: -0.78 .. +0.78, y: 0.62 .. 2.02
  const cabX0 = -1.64;
  const cabX1 = -0.18;
  const cabHalfZ = 0.78;
  const cabWallT = 0.09;
  const cabWaistY = 1.32;
  const cabRoofY = 2.02;
  const cabMidX = (cabX0 + cabX1) / 2;
  const cabLen = cabX1 - cabX0;
  const winH = cabRoofY - cabWaistY;
  const frontRakeOffset = 0.09; // Forward trawler windshield overhang at cabRoofY

  // Lower riveted iron cabin front skirt
  const frontSkirt = addMesh(
    wheelhouseGroup,
    new THREE.BoxGeometry(cabWallT, cabWaistY - deckY, cabHalfZ * 2),
    cabinIronMat,
    'wheelhouse',
    'WheelhouseFrontSkirt',
    24
  );
  frontSkirt.position.set(cabX0 + cabWallT / 2, (deckY + cabWaistY) / 2, 0);

  // Seamless Extruded Side Walls (Port & Starboard) matching the exact forward windshield rake,
  // with crisp rectangular window cutouts & zero front-corner gaps!
  const sideWallShape = new THREE.Shape();
  sideWallShape.moveTo(cabX0, deckY);
  sideWallShape.lineTo(cabX1, deckY);
  sideWallShape.lineTo(cabX1, cabRoofY);
  sideWallShape.lineTo(cabX0 - frontRakeOffset, cabRoofY);
  sideWallShape.lineTo(cabX0, cabWaistY);
  sideWallShape.closePath();

  // Forward side window hole
  const sideWin1 = new THREE.Path();
  sideWin1.moveTo(cabX0 + 0.12, cabWaistY + 0.08);
  sideWin1.lineTo(-0.82, cabWaistY + 0.08);
  sideWin1.lineTo(-0.82, cabRoofY - 0.10);
  sideWin1.lineTo(cabX0 + 0.05, cabRoofY - 0.10);
  sideWin1.closePath();
  sideWallShape.holes.push(sideWin1);

  // Aft quarter side window hole
  const sideWin2 = new THREE.Path();
  sideWin2.moveTo(-0.68, cabWaistY + 0.08);
  sideWin2.lineTo(cabX1 - 0.14, cabWaistY + 0.08);
  sideWin2.lineTo(cabX1 - 0.14, cabRoofY - 0.10);
  sideWin2.lineTo(-0.68, cabRoofY - 0.10);
  sideWin2.closePath();
  sideWallShape.holes.push(sideWin2);

  for (const side of [1, -1] as const) {
    const sideWallGeo = new THREE.ExtrudeGeometry(sideWallShape, {
      depth: cabWallT,
      bevelEnabled: false,
    });
    const zOffset = side > 0 ? cabHalfZ - cabWallT : -cabHalfZ;
    sideWallGeo.translate(0, 0, zOffset);
    addMesh(
      wheelhouseGroup,
      sideWallGeo,
      cabinIronMat,
      'wheelhouse',
      `WheelhouseSideWall_${side > 0 ? 'Port' : 'Stbd'}`,
      24
    );

    const sideZ = side * (cabHalfZ - cabWallT / 2);

    // Recessed forward & aft tinted side glass panes (tucked inside extruded steel frame)
    const fwdPane = addMesh(
      wheelhouseGroup,
      new THREE.BoxGeometry(0.80, winH - 0.16, 0.026),
      glassMat,
      'wheelhouse',
      `SideGlassFwd_${side > 0 ? 'Port' : 'Stbd'}`,
      0
    );
    fwdPane.position.set(-1.21, cabWaistY + winH / 2, sideZ);

    const aftPane = addMesh(
      wheelhouseGroup,
      new THREE.BoxGeometry(0.38, winH - 0.16, 0.03),
      glassMat,
      'wheelhouse',
      `SideGlassAft_${side > 0 ? 'Port' : 'Stbd'}`,
      0
    );
    aftPane.position.set(-0.50, cabWaistY + winH / 2, sideZ);
  }

  // Open Rear Cabin Entry Header Beam & Threshold (connects Port & Starboard walls seamlessly)
  const aftHeader = addMesh(
    wheelhouseGroup,
    new THREE.BoxGeometry(0.11, 0.16, cabHalfZ * 2),
    cabinTrimMat,
    'wheelhouse',
    'WheelhouseAftDoorHeader',
    24
  );
  aftHeader.position.set(cabX1 - 0.055, cabRoofY - 0.08, 0);

  // Forward-raked Windshield Wall Assembly (exact rake angle matching side walls!)
  const rakeAngle = Math.atan2(frontRakeOffset, winH);
  const slantWinH = Math.hypot(frontRakeOffset, winH) + 0.01;
  const windGroup = new THREE.Group();
  windGroup.name = 'WheelhouseWindshieldFrame';
  windGroup.position.set(cabX0 + 0.045, cabWaistY, 0);
  windGroup.rotation.z = rakeAngle;
  wheelhouseGroup.add(windGroup);

  // Horizontal bottom & top windshield sills
  const sillBot = addMesh(
    windGroup,
    new THREE.BoxGeometry(0.10, 0.09, cabHalfZ * 2),
    cabinTrimMat,
    'wheelhouse',
    'WindshieldSillBottom',
    24
  );
  sillBot.position.set(0, 0.04, 0);
  const sillTop = addMesh(
    windGroup,
    new THREE.BoxGeometry(0.10, 0.09, cabHalfZ * 2),
    cabinTrimMat,
    'wheelhouse',
    'WindshieldSillTop',
    24
  );
  sillTop.position.set(0, slantWinH - 0.04, 0);

  // 3 Windshield mullions (port, center, starboard)
  for (const mz of [-cabHalfZ + 0.055, 0, cabHalfZ - 0.055]) {
    const mullion = addMesh(
      windGroup,
      new THREE.BoxGeometry(0.10, slantWinH, 0.11),
      cabinIronMat,
      'wheelhouse',
      'WindshieldMullion',
      24
    );
    mullion.position.set(0, slantWinH / 2, mz);
  }

  // Twin recessed dark tinted glass front windshields
  for (const side of [1, -1] as const) {
    const pane = addMesh(
      windGroup,
      new THREE.BoxGeometry(0.03, slantWinH - 0.16, cabHalfZ - 0.16),
      glassMat,
      'wheelhouse',
      `FrontWindshieldGlass_${side > 0 ? 'Port' : 'Stbd'}`,
      0
    );
    pane.position.set(0, slantWinH / 2, side * (cabHalfZ / 2));
  }

  // Overhanging Riveted Steel Roof with Rain Visor & Rim Lip
  const roofMain = addMesh(
    wheelhouseGroup,
    new THREE.BoxGeometry(cabLen + 0.28, 0.10, cabHalfZ * 2 + 0.18),
    cabinIronMat,
    'wheelhouse',
    'WheelhouseRoof',
    22
  );
  roofMain.position.set(cabMidX - 0.05, cabRoofY + 0.04, 0);

  const roofRim = addMesh(
    wheelhouseGroup,
    new THREE.BoxGeometry(cabLen + 0.34, 0.045, cabHalfZ * 2 + 0.24),
    cabinTrimMat,
    'wheelhouse',
    'WheelhouseRoofTrim',
    22
  );
  roofRim.position.set(cabMidX - 0.05, cabRoofY + 0.01, 0);

  // Short Iron Mast, Crosstree Yardarm & Glowing Amber Beacon Light
  const mastBase = addMesh(
    wheelhouseGroup,
    new THREE.CylinderGeometry(0.11, 0.14, 0.08, 8),
    cabinTrimMat,
    'wheelhouse',
    'ShortMastBase',
    24
  );
  mastBase.position.set(-0.98, cabRoofY + 0.12, 0);

  const mastPole = addMesh(
    wheelhouseGroup,
    new THREE.CylinderGeometry(0.035, 0.055, 1.12, 8),
    cabinTrimMat,
    'wheelhouse',
    'ShortMastPole',
    26
  );
  mastPole.position.set(-0.94, cabRoofY + 0.66, 0);
  mastPole.rotation.z = -0.10; // Slight aft trawler mast rake!

  const mastStrut = addMesh(
    wheelhouseGroup,
    new THREE.CylinderGeometry(0.022, 0.022, 0.68, 6),
    cabinTrimMat,
    'wheelhouse',
    'ShortMastStrut',
    26
  );
  mastStrut.position.set(-1.14, cabRoofY + 0.38, 0);
  mastStrut.rotation.z = -0.58;

  const yardarm = addMesh(
    wheelhouseGroup,
    new THREE.CylinderGeometry(0.02, 0.02, 0.56, 6),
    cabinTrimMat,
    'wheelhouse',
    'MastYardarm',
    26
  );
  yardarm.rotation.x = Math.PI / 2;
  yardarm.position.set(-0.91, cabRoofY + 0.88, 0);

  const beaconCap = addMesh(
    wheelhouseGroup,
    new THREE.CylinderGeometry(0.055, 0.048, 0.04, 8),
    spotlightBrassMat,
    'wheelhouse',
    'MastBeaconBase',
    24
  );
  beaconCap.position.set(-0.88, cabRoofY + 1.22, 0);

  const beaconBulb = addMesh(
    wheelhouseGroup,
    new THREE.CylinderGeometry(0.042, 0.048, 0.095, 8),
    beaconMat,
    'wheelhouse',
    'MastBeaconLight',
    28
  );
  beaconBulb.position.set(-0.88, cabRoofY + 1.28, 0);

  // Marine Brass Roof Spotlight (forward-port roof brow, facing bow!)
  const spotGroup = new THREE.Group();
  spotGroup.name = 'RoofBrassSpotlight';
  spotGroup.position.set(-1.50, cabRoofY + 0.14, 0.34);
  wheelhouseGroup.add(spotGroup);

  addMesh(spotGroup, new THREE.BoxGeometry(0.08, 0.12, 0.16), cabinTrimMat, 'wheelhouse', 'SpotlightYoke', 24);
  const spotBody = addMesh(
    spotGroup,
    new THREE.CylinderGeometry(0.11, 0.095, 0.18, 10),
    spotlightBrassMat,
    'wheelhouse',
    'SpotlightHousing',
    24
  );
  spotBody.rotation.z = Math.PI / 2;
  spotBody.position.set(0, 0.12, 0);

  const spotLens = addMesh(
    spotGroup,
    new THREE.CylinderGeometry(0.095, 0.095, 0.03, 10),
    spotlightMat,
    'wheelhouse',
    'SpotlightLens',
    0
  );
  spotLens.rotation.z = Math.PI / 2;
  spotLens.position.set(-0.095, 0.12, 0);

  // Roof VHF / Radar Electronics Box + Whip Antenna (visible in Cockpit Inset)
  const vhfBox = addMesh(
    wheelhouseGroup,
    new THREE.BoxGeometry(0.26, 0.14, 0.28),
    cabinTrimMat,
    'wheelhouse',
    'RoofVHFBox',
    24
  );
  vhfBox.position.set(-0.46, cabRoofY + 0.16, -0.26);

  const vhfAntenna = addMesh(
    wheelhouseGroup,
    new THREE.CylinderGeometry(0.012, 0.016, 0.56, 6),
    cabinTrimMat,
    'wheelhouse',
    'RoofVHFAntenna',
    0
  );
  vhfAntenna.position.set(-0.40, cabRoofY + 0.48, -0.34);

  // Vertical Iron Exhaust Stack with Heat Shield Collar & Curved Aft Outlet
  const exhaustX = -0.14;
  const exhaustZ = -0.46;
  const exhaustPipe = addMesh(
    wheelhouseGroup,
    new THREE.CylinderGeometry(0.078, 0.088, 1.98, 10),
    cabinTrimMat,
    'wheelhouse',
    'ExhaustStackPipe',
    24
  );
  exhaustPipe.position.set(exhaustX, deckY + 0.99, exhaustZ);

  const exhaustShield = addMesh(
    wheelhouseGroup,
    new THREE.CylinderGeometry(0.11, 0.11, 0.72, 10),
    cabinIronMat,
    'wheelhouse',
    'ExhaustHeatShield',
    24
  );
  exhaustShield.position.set(exhaustX, deckY + 1.15, exhaustZ);

  const exhaustElbow = new THREE.CatmullRomCurve3([
    new THREE.Vector3(exhaustX, deckY + 1.96, exhaustZ),
    new THREE.Vector3(exhaustX + 0.04, deckY + 2.12, exhaustZ),
    new THREE.Vector3(exhaustX + 0.22, deckY + 2.18, exhaustZ),
  ]);
  addMesh(
    wheelhouseGroup,
    new THREE.TubeGeometry(exhaustElbow, 8, 0.072, 8, false),
    cabinTrimMat,
    'wheelhouse',
    'ExhaustCurvedTip',
    26
  );

  // Animated Exhaust Smoke Puffs (excluded from GLB/OBJ exports)
  const smokePuffs: FishingBoatSmokePuff[] = [];
  const smokeGeo = trackGeo(new THREE.DodecahedronGeometry(0.095, 0));
  for (let i = 0; i < 6; i++) {
    const smMat = new THREE.MeshStandardMaterial({
      color: '#D7E0E8',
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      flatShading: true,
    });
    disposables.push(smMat);
    const puff = new THREE.Mesh(smokeGeo, smMat);
    puff.name = `ExhaustSmokePuff_${i}`;
    puff.userData = { partId: 'wheelhouse', excludeFromExport: true };
    puff.position.set(exhaustX + 0.26, deckY + 2.24, exhaustZ);
    wheelhouseGroup.add(puff);
    smokePuffs.push({ mesh: puff, material: smMat, phase: i / 6 });
  }

  // Port-Mounted Orange & White Life Preserver Ring on Wheelhouse Wall
  const buoyGroup = new THREE.Group();
  buoyGroup.name = 'WheelhouseLifebuoy';
  buoyGroup.position.set(-0.82, 1.00, cabHalfZ + 0.06);
  wheelhouseGroup.add(buoyGroup);

  const buoyMain = addMesh(
    buoyGroup,
    new THREE.TorusGeometry(0.24, 0.068, 8, 16),
    buoyOrangeMat,
    'wheelhouse',
    'LifebuoyRing',
    28
  );
  buoyMain.rotation.y = 0;

  for (let b = 0; b < 4; b++) {
    const a = (b / 4) * Math.PI * 2 + Math.PI / 4;
    const strap = addMesh(
      buoyGroup,
      new THREE.TorusGeometry(0.074, 0.018, 6, 10),
      buoyWhiteMat,
      'wheelhouse',
      `LifebuoyStrap_${b}`,
      0
    );
    strap.position.set(Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0);
    strap.rotation.z = a + Math.PI / 2;
    strap.rotation.y = Math.PI / 2;
  }

  // =========================================================================
  // MODULE 3: SUBMERGED 3-BLADE BRASS PROPELLER & STERN IRON RUDDER
  // =========================================================================
  const propulsionGroup = new THREE.Group();
  propulsionGroup.name = 'PropellerAndSternRudder';
  exportRoot.add(propulsionGroup);
  registerExplodable('propulsion', propulsionGroup, [0.95, -0.30, 0]);

  const propBronzeMat = createPartMaterial('propulsion', {
    color: FISHING_BOAT_PALETTE.brassGold,
    roughness: 0.28,
    metalness: 0.86,
  });
  const shaftSteelMat = createPartMaterial('propulsion', {
    color: '#636D76',
    roughness: 0.36,
    metalness: 0.78,
  });
  const rudderRedMat = createPartMaterial('propulsion', {
    color: FISHING_BOAT_PALETTE.lowerHullRed,
    roughness: 0.62,
    metalness: 0.28,
  });
  const rudderIronMat = createPartMaterial('propulsion', {
    color: FISHING_BOAT_PALETTE.hullIronDark,
    roughness: 0.48,
    metalness: 0.62,
  });

  // Angled Stern Tube & Propeller Drive Shaft emerging from Keel Skeg
  const propShaft = addMesh(
    propulsionGroup,
    new THREE.CylinderGeometry(0.04, 0.045, 0.64, 8),
    shaftSteelMat,
    'propulsion',
    'PropellerShaft',
    24
  );
  propShaft.rotation.z = Math.PI / 2 - 0.14;
  propShaft.position.set(2.44, -0.06, 0);

  const sternBoss = addMesh(
    propulsionGroup,
    new THREE.CylinderGeometry(0.07, 0.07, 0.18, 8),
    rudderIronMat,
    'propulsion',
    'PropellerSternBoss',
    24
  );
  sternBoss.rotation.z = Math.PI / 2 - 0.14;
  sternBoss.position.set(2.36, -0.05, 0);

  // Spinning 3-Blade Bronze Propeller Pivot
  const propellerPivot = new THREE.Group();
  propellerPivot.name = 'SpinningBronzePropeller';
  propellerPivot.position.set(2.74, -0.10, 0);
  propellerPivot.rotation.z = -0.14;
  propulsionGroup.add(propellerPivot);

  const propHub = addMesh(
    propellerPivot,
    new THREE.ConeGeometry(0.062, 0.18, 8),
    propBronzeMat,
    'propulsion',
    'PropellerHubCone',
    22
  );
  propHub.rotation.z = -Math.PI / 2;
  propHub.position.x = 0.05;

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, 0);
  bladeShape.quadraticCurveTo(0.09, 0.08, 0.075, 0.21);
  bladeShape.quadraticCurveTo(0.0, 0.26, -0.07, 0.20);
  bladeShape.quadraticCurveTo(-0.08, 0.08, 0, 0);
  const bladeGeoTemplate = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.022, bevelEnabled: false });
  bladeGeoTemplate.translate(0, 0.02, -0.011);

  for (let b = 0; b < 3; b++) {
    const bladeHolder = new THREE.Group();
    bladeHolder.rotation.x = (b / 3) * Math.PI * 2;
    propellerPivot.add(bladeHolder);

    const blade = addMesh(
      bladeHolder,
      bladeGeoTemplate.clone(),
      propBronzeMat,
      'propulsion',
      `PropellerBlade_${b + 1}`,
      24
    );
    blade.rotation.y = 0.52;
  }
  bladeGeoTemplate.dispose();

  // Pivoting Stern Rudder Assembly mounted on Flat Iron Transom
  const rudderAssembly = new THREE.Group();
  rudderAssembly.name = 'SternRudderAssembly';
  rudderAssembly.position.set(3.12, 0.04, 0);
  propulsionGroup.add(rudderAssembly);

  // Vertical iron rudder post running up outside the stern transom
  const rudderStock = addMesh(
    rudderAssembly,
    new THREE.CylinderGeometry(0.042, 0.048, 1.44, 8),
    rudderIronMat,
    'propulsion',
    'SternRudderStock',
    24
  );
  rudderStock.position.set(0.03, 0.34, 0);

  // Upper & lower iron gudgeon/pintle transom hinge brackets
  for (const hy of [0.34, 0.82]) {
    const hinge = addMesh(
      rudderAssembly,
      new THREE.BoxGeometry(0.16, 0.08, 0.16),
      rudderIronMat,
      'propulsion',
      'RudderTransomHinge',
      22
    );
    hinge.position.set(-0.02, hy, 0);
  }

  // Top rudder quadrant/steering cap on stern gunwale
  const rudderHead = addMesh(
    rudderAssembly,
    new THREE.BoxGeometry(0.24, 0.07, 0.14),
    rudderIronMat,
    'propulsion',
    'RudderSteeringHead',
    22
  );
  rudderHead.position.set(-0.08, 1.07, 0);

  // Submerged Dark-Red Anti-Fouling Iron Rudder Blade
  const rudderBladeShape = new THREE.Shape();
  rudderBladeShape.moveTo(0.0, 0.34);
  rudderBladeShape.lineTo(0.32, 0.28);
  rudderBladeShape.lineTo(0.29, -0.34);
  rudderBladeShape.lineTo(0.02, -0.38);
  rudderBladeShape.closePath();
  const rudderBladeGeo = new THREE.ExtrudeGeometry(rudderBladeShape, { depth: 0.075, bevelEnabled: false });
  rudderBladeGeo.translate(0.01, 0, -0.0375);
  addMesh(rudderAssembly, rudderBladeGeo, rudderRedMat, 'propulsion', 'SternRudderBlade', 22);

  // =========================================================================
  // MODULE 4: METAL HELM CONSOLE, SONAR FISH-FINDER, WHEEL, THROTTLE & SEAT
  // =========================================================================
  const helmGroup = new THREE.Group();
  helmGroup.name = 'WheelhouseHelmAndSeat';
  exportRoot.add(helmGroup);
  registerExplodable('helm', helmGroup, [-0.32, 0.55, 0]);

  const helmIronMat = createPartMaterial('helm', {
    color: '#6D7780',
    roughness: 0.54,
    metalness: 0.46,
  });
  const helmDarkMat = createPartMaterial('helm', {
    color: '#3B444C',
    roughness: 0.48,
    metalness: 0.52,
  });
  const wheelWoodMat = createPartMaterial('helm', {
    color: '#8E623A',
    roughness: 0.65,
    metalness: 0.08,
  });
  const helmBrassMat = createPartMaterial('helm', {
    color: FISHING_BOAT_PALETTE.brassGold,
    roughness: 0.32,
    metalness: 0.8,
  });
  const sonarMat = createPartMaterial('helm', {
    map: sonarTex,
    emissiveMap: sonarTex,
    emissive: new THREE.Color('#34E878'),
    emissiveIntensity: 0.78,
    roughness: 0.22,
    metalness: 0.08,
  });
  const rpmMat = createPartMaterial('helm', {
    map: rpmGaugeTex,
    roughness: 0.32,
    metalness: 0.1,
  });
  const speedMat = createPartMaterial('helm', {
    map: speedGaugeTex,
    roughness: 0.32,
    metalness: 0.1,
  });
  const throttleRedMat = createPartMaterial('helm', {
    color: '#D94336',
    roughness: 0.35,
    metalness: 0.12,
  });
  const seatCharcoalMat = createPartMaterial('helm', {
    color: FISHING_BOAT_PALETTE.seatCharcoal,
    roughness: 0.66,
    metalness: 0.14,
  });
  const seatBackIconMat = createPartMaterial('helm', {
    map: seatIconTex,
    roughness: 0.66,
    metalness: 0.14,
  });

  // Riveted Metal Helm Console Cabinet inside Wheelhouse
  const consoleBase = addMesh(
    helmGroup,
    new THREE.BoxGeometry(0.46, 0.62, 1.24),
    helmIronMat,
    'helm',
    'MetalHelmConsoleBase',
    24
  );
  consoleBase.position.set(-1.32, deckY + 0.31, 0);

  const consoleFascia = addMesh(
    helmGroup,
    new THREE.BoxGeometry(0.36, 0.20, 1.22),
    helmDarkMat,
    'helm',
    'HelmInstrumentFascia',
    24
  );
  consoleFascia.position.set(-1.26, deckY + 0.66, 0);
  consoleFascia.rotation.z = -0.38;

  // Dual Analog Gauges (RPM & SPS) mounted flush on the sloped helm fascia facing aft & up!
  for (let g = 0; g < 2; g++) {
    const gz = 0.36 - g * 0.22;
    const dialBezel = addMesh(
      helmGroup,
      new THREE.CylinderGeometry(0.082, 0.086, 0.036, 12),
      helmBrassMat,
      'helm',
      `HelmGaugeBezel_${g}`,
      26
    );
    dialBezel.rotation.z = -0.38;
    dialBezel.position.set(-1.182, deckY + 0.747, gz);

    const dialFace = addMesh(
      helmGroup,
      new THREE.CylinderGeometry(0.072, 0.072, 0.012, 12),
      g === 0 ? rpmMat : speedMat,
      'helm',
      `HelmGaugeFace_${g}`,
      0
    );
    dialFace.rotation.z = -0.38;
    dialFace.position.set(-1.175, deckY + 0.762, gz);
  }

  // Sonar Fish-Finder Monitor (starboard side of helm console, tilted cleanly toward captain!)
  const sonarUnit = new THREE.Group();
  sonarUnit.name = 'SonarFishFinderUnit';
  sonarUnit.position.set(-1.14, deckY + 0.77, -0.22);
  sonarUnit.rotation.order = 'YXZ';
  sonarUnit.rotation.y = -0.18;
  sonarUnit.rotation.z = 0.30;
  helmGroup.add(sonarUnit);

  addMesh(
    sonarUnit,
    new THREE.BoxGeometry(0.14, 0.25, 0.34),
    helmDarkMat,
    'helm',
    'SonarFishFinderHousing',
    24
  );

  const sonarScreen = addMesh(
    sonarUnit,
    new THREE.PlaneGeometry(0.28, 0.19),
    sonarMat,
    'helm',
    'SonarFishFinderScreen',
    0
  );
  sonarScreen.position.set(0.073, 0, 0);
  sonarScreen.rotation.y = Math.PI / 2;

  // Spoked Wooden & Brass Ship's Steering Wheel Pivot
  const steeringWheel = new THREE.Group();
  steeringWheel.name = 'HelmSteeringWheel';
  steeringWheel.position.set(-1.03, deckY + 0.56, 0.18);
  steeringWheel.rotation.z = 0.28;
  helmGroup.add(steeringWheel);

  const wheelHub = addMesh(
    steeringWheel,
    new THREE.CylinderGeometry(0.055, 0.062, 0.14, 8),
    helmBrassMat,
    'helm',
    'SteeringWheelHub',
    24
  );
  wheelHub.rotation.z = Math.PI / 2;
  wheelHub.position.x = -0.04;

  const wheelRim = addMesh(
    steeringWheel,
    new THREE.TorusGeometry(0.21, 0.024, 8, 16),
    wheelWoodMat,
    'helm',
    'SteeringWheelRim',
    28
  );
  wheelRim.rotation.y = Math.PI / 2;
  wheelRim.position.x = 0.02;

  for (let sp = 0; sp < 6; sp++) {
    const a = (sp / 6) * Math.PI * 2;
    const spoke = addMesh(
      steeringWheel,
      new THREE.CylinderGeometry(0.014, 0.016, 0.50, 6),
      wheelWoodMat,
      'helm',
      `SteeringSpoke_${sp}`,
      28
    );
    spoke.position.set(0.02, 0, 0);
    spoke.rotation.x = a;
  }

  // Slotted Throttle Quadrant & Red-Knobbed Throttle Lever
  const throttleBox = addMesh(
    helmGroup,
    new THREE.BoxGeometry(0.18, 0.14, 0.10),
    helmDarkMat,
    'helm',
    'ThrottleQuadrant',
    24
  );
  throttleBox.position.set(-1.12, deckY + 0.64, -0.49);

  const throttleLever = new THREE.Group();
  throttleLever.name = 'ThrottleLeverPivot';
  throttleLever.position.set(-1.12, deckY + 0.66, -0.49);
  helmGroup.add(throttleLever);

  const leverStalk = addMesh(
    throttleLever,
    new THREE.CylinderGeometry(0.014, 0.016, 0.22, 6),
    helmBrassMat,
    'helm',
    'ThrottleLeverStalk',
    0
  );
  leverStalk.position.y = 0.10;

  const leverKnob = addMesh(
    throttleLever,
    new THREE.SphereGeometry(0.036, 8, 8),
    throttleRedMat,
    'helm',
    'ThrottleRedKnob',
    0
  );
  leverKnob.position.y = 0.22;

  // Contoured Charcoal Roblox VehicleSeat on Steel Pedestal (3-player vessel!)
  const seatGroup = new THREE.Group();
  seatGroup.name = 'RobloxVehicleSeat';
  seatGroup.position.set(-0.56, deckY, 0.18);
  helmGroup.add(seatGroup);

  const seatPedestal = addMesh(
    seatGroup,
    new THREE.CylinderGeometry(0.10, 0.16, 0.28, 8),
    helmDarkMat,
    'helm',
    'VehicleSeatPedestal',
    24
  );
  seatPedestal.position.y = 0.14;

  const seatCushion = addMesh(
    seatGroup,
    new THREE.BoxGeometry(0.50, 0.11, 0.52),
    seatCharcoalMat,
    'helm',
    'VehicleSeatCushion',
    22
  );
  seatCushion.position.set(0, 0.32, 0);

  const seatBack = addMesh(
    seatGroup,
    new THREE.BoxGeometry(0.11, 0.56, 0.50),
    seatCharcoalMat,
    'helm',
    'VehicleSeatBackrest',
    22
  );
  seatBack.position.set(0.22, 0.62, 0);
  seatBack.rotation.z = -0.14;

  // White Roblox seat icon decal mounted flush on the angled inner backrest face
  const seatIcon = addMesh(
    seatBack,
    new THREE.PlaneGeometry(0.24, 0.24),
    seatBackIconMat,
    'helm',
    'VehicleSeatIconDecal',
    0
  );
  seatIcon.position.set(-0.058, 0.01, 0);
  seatIcon.rotation.y = -Math.PI / 2;

  // Side seat bolsters
  for (const side of [1, -1] as const) {
    const bolster = addMesh(
      seatGroup,
      new THREE.BoxGeometry(0.42, 0.10, 0.07),
      seatCharcoalMat,
      'helm',
      `SeatBolster_${side > 0 ? 'Port' : 'Stbd'}`,
      24
    );
    bolster.position.set(0.02, 0.40, side * 0.24);
  }

  // Crew Folding Bench inside Aft-Starboard Wheelhouse Corner (Seating: 3 Players)
  const crewBench = addMesh(
    helmGroup,
    new THREE.BoxGeometry(0.42, 0.08, 0.42),
    helmIronMat,
    'helm',
    'CrewJumpSeat',
    24
  );
  crewBench.position.set(-0.56, deckY + 0.34, -0.46);
  for (const lz of [-0.62, -0.30]) {
    const leg = addMesh(helmGroup, new THREE.BoxGeometry(0.06, 0.34, 0.06), helmDarkMat, 'helm', 'CrewSeatLeg', 26);
    leg.position.set(-0.56, deckY + 0.17, lz);
  }

  // =========================================================================
  // MODULE 5: SIDE NET WINCH, DUAL FISHING ROD RACKS & RODS, COOLER & CRATE
  // =========================================================================
  const fishingGearGroup = new THREE.Group();
  fishingGearGroup.name = 'CommercialFishingGearPack';
  exportRoot.add(fishingGearGroup);
  registerExplodable('fishingGear', fishingGearGroup, [0.42, 0.68, 0]);

  const winchSteelMat = createPartMaterial('fishingGear', {
    color: '#535C65',
    roughness: 0.46,
    metalness: 0.64,
  });
  const winchCableMat = createPartMaterial('fishingGear', {
    color: '#9C8F70',
    roughness: 0.86,
    metalness: 0.04,
  });
  const netGreenMat = createPartMaterial('fishingGear', {
    color: '#737D63',
    roughness: 0.9,
    metalness: 0.02,
  });
  const rodWoodMat = createPartMaterial('fishingGear', {
    color: '#8D603B',
    roughness: 0.62,
    metalness: 0.08,
  });
  const rodMetalMat = createPartMaterial('fishingGear', {
    color: '#9BA5AE',
    roughness: 0.34,
    metalness: 0.78,
  });
  const rodLineMat = createPartMaterial('fishingGear', {
    color: '#E6ECEF',
    roughness: 0.4,
    metalness: 0.1,
  });
  const coolerOrangeMat = createPartMaterial('fishingGear', {
    color: FISHING_BOAT_PALETTE.coolerOrange,
    roughness: 0.42,
    metalness: 0.06,
  });
  const coolerWhiteMat = createPartMaterial('fishingGear', {
    color: FISHING_BOAT_PALETTE.coolerWhite,
    roughness: 0.36,
    metalness: 0.04,
  });
  const crateWoodMat = createPartMaterial('fishingGear', {
    map: tackleCrateTex,
    roughness: 0.78,
    metalness: 0.04,
  });
  const crateTrimMat = createPartMaterial('fishingGear', {
    color: '#785834',
    roughness: 0.82,
    metalness: 0.04,
  });
  const lureRedMat = createPartMaterial('fishingGear', {
    color: '#D8513E',
    roughness: 0.45,
    metalness: 0.08,
  });
  const lureTealMat = createPartMaterial('fishingGear', {
    color: '#2A9D8F',
    roughness: 0.45,
    metalness: 0.08,
  });
  const lureYellowMat = createPartMaterial('fishingGear', {
    color: '#E9C46A',
    roughness: 0.45,
    metalness: 0.08,
  });

  // 5A. Side Net Winch Assembly (Port aft deck: x = 1.62, z = +0.78)
  const winchGroup = new THREE.Group();
  winchGroup.name = 'SideNetWinchAssembly';
  winchGroup.position.set(1.62, deckY, 0.78);
  fishingGearGroup.add(winchGroup);

  const winchBase = addMesh(
    winchGroup,
    new THREE.BoxGeometry(0.82, 0.07, 0.48),
    winchSteelMat,
    'fishingGear',
    'NetWinchBaseplate',
    22
  );
  winchBase.position.y = 0.035;

  // Twin A-frame side stanchions
  for (const sx of [-0.32, 0.32]) {
    const stanchion = addMesh(
      winchGroup,
      new THREE.BoxGeometry(0.08, 0.56, 0.34),
      winchSteelMat,
      'fishingGear',
      'NetWinchStanchion',
      22
    );
    stanchion.position.set(sx, 0.31, 0);
  }

  // Side drive gear motor & hand brake wheel
  const winchMotor = addMesh(
    winchGroup,
    new THREE.CylinderGeometry(0.14, 0.14, 0.16, 10),
    winchSteelMat,
    'fishingGear',
    'NetWinchDriveMotor',
    24
  );
  winchMotor.rotation.z = Math.PI / 2;
  winchMotor.position.set(-0.44, 0.38, 0);

  const brakeWheel = addMesh(
    winchGroup,
    new THREE.TorusGeometry(0.12, 0.022, 6, 12),
    winchSteelMat,
    'fishingGear',
    'NetWinchBrakeWheel',
    0
  );
  brakeWheel.rotation.y = Math.PI / 2;
  brakeWheel.position.set(0.41, 0.38, 0);

  // Spinning Cable Drum Pivot (aligned along X so cable hauls over the Port gunwale!)
  const netWinchDrum = new THREE.Group();
  netWinchDrum.name = 'NetWinchCableDrum';
  netWinchDrum.position.set(0, 0.38, 0);
  winchGroup.add(netWinchDrum);

  // Two large steel drum flanges
  for (const fx of [-0.26, 0.26]) {
    const flange = addMesh(
      netWinchDrum,
      new THREE.CylinderGeometry(0.24, 0.24, 0.036, 12),
      winchSteelMat,
      'fishingGear',
      'WinchDrumFlange',
      24
    );
    flange.rotation.z = Math.PI / 2;
    flange.position.x = fx;
  }

  // Wound cable ribs across drum core
  for (let c = 0; c < 9; c++) {
    const cx = -0.21 + (c / 8) * 0.42;
    const cableRing = addMesh(
      netWinchDrum,
      new THREE.TorusGeometry(0.168, 0.027, 6, 12),
      winchCableMat,
      'fishingGear',
      `WinchCableCoil_${c}`,
      0
    );
    cableRing.rotation.y = Math.PI / 2;
    cableRing.position.x = cx;
  }

  // Folded Fishing Net Pad stowed right behind the Net Winch (matches Top View)
  const netPad = addMesh(
    fishingGearGroup,
    new THREE.BoxGeometry(0.56, 0.14, 0.42),
    netGreenMat,
    'fishingGear',
    'StowedFishingNetPad',
    26
  );
  netPad.position.set(2.38, deckY + 0.07, 0.72);
  for (let n = 0; n < 3; n++) {
    const fold = addMesh(
      fishingGearGroup,
      new THREE.TorusGeometry(0.11 + n * 0.03, 0.028, 6, 12),
      netGreenMat,
      'fishingGear',
      `FishingNetFold_${n}`,
      0
    );
    fold.rotation.x = Math.PI / 2;
    fold.position.set(2.36 + (n - 1) * 0.05, deckY + 0.15, 0.72);
  }

  // 5B. Starboard Dual Fishing Rod Racks & 2 Angled Fishing Rods (z = -0.98)
  const rackRail = addMesh(
    fishingGearGroup,
    new THREE.BoxGeometry(1.16, 0.08, 0.10),
    winchSteelMat,
    'fishingGear',
    'StarboardRodRackRail',
    24
  );
  rackRail.position.set(1.42, 0.94, -1.00);

  const buildFishingRodRig = (xPos: number, label: string): THREE.Group => {
    const holderSocket = addMesh(
      fishingGearGroup,
      new THREE.CylinderGeometry(0.042, 0.042, 0.28, 8),
      winchSteelMat,
      'fishingGear',
      `RodHolderSocket_${label}`,
      24
    );
    holderSocket.position.set(xPos, 1.00, -0.96);
    holderSocket.rotation.z = -0.44; // Angled aft!
    holderSocket.rotation.x = -0.18; // Angled slightly outward!

    const rodPivot = new THREE.Group();
    rodPivot.name = `FishingRod_${label}`;
    rodPivot.position.set(xPos + 0.04, 1.08, -0.98);
    rodPivot.rotation.z = -0.44;
    rodPivot.rotation.x = -0.18;
    fishingGearGroup.add(rodPivot);

    // Lower grip handle
    const handle = addMesh(
      rodPivot,
      new THREE.CylinderGeometry(0.028, 0.03, 0.34, 6),
      winchCableMat,
      'fishingGear',
      `RodGrip_${label}`,
      26
    );
    handle.position.y = 0.04;

    // Tapered rod shaft (2 segments for slight arc)
    const seg1 = addMesh(
      rodPivot,
      new THREE.CylinderGeometry(0.020, 0.026, 0.88, 6),
      rodWoodMat,
      'fishingGear',
      `RodBlankLower_${label}`,
      26
    );
    seg1.position.y = 0.62;

    const seg2 = addMesh(
      rodPivot,
      new THREE.CylinderGeometry(0.011, 0.020, 0.84, 6),
      rodWoodMat,
      'fishingGear',
      `RodBlankTip_${label}`,
      26
    );
    seg2.position.set(0.06, 1.44, 0);
    seg2.rotation.z = -0.14;

    // Metallic baitcaster/spinning reel
    const reel = addMesh(
      rodPivot,
      new THREE.CylinderGeometry(0.062, 0.062, 0.07, 8),
      rodMetalMat,
      'fishingGear',
      `RodReel_${label}`,
      24
    );
    reel.rotation.x = Math.PI / 2;
    reel.position.set(0.06, 0.28, 0);

    // 3 Guide rings + taut fishing line from reel to tip
    for (const [gx, gy] of [
      [0.035, 0.72],
      [0.055, 1.16],
      [0.125, 1.80],
    ]) {
      const ring = addMesh(
        rodPivot,
        new THREE.TorusGeometry(0.022, 0.006, 5, 8),
        rodMetalMat,
        'fishingGear',
        `RodGuideRing_${label}`,
        0
      );
      ring.position.set(gx, gy, 0);
    }

    const lineCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.06, 0.28, 0),
      new THREE.Vector3(0.05, 0.72, 0),
      new THREE.Vector3(0.07, 1.16, 0),
      new THREE.Vector3(0.13, 1.82, 0),
      new THREE.Vector3(0.76, 0.54, -0.18),
    ]);
    addMesh(
      rodPivot,
      new THREE.TubeGeometry(lineCurve, 12, 0.0055, 4, false),
      rodLineMat,
      'fishingGear',
      `RodFishingLine_${label}`,
      0
    );

    return rodPivot;
  };

  const rodForward = buildFishingRodRig(1.12, 'Forward');
  const rodAft = buildFishingRodRig(1.66, 'Aft');

  // 5C. Orange & White Fish Cooler Box on Rear Work Deck (x = 2.52, z = -0.24)
  const coolerGroup = new THREE.Group();
  coolerGroup.name = 'FishCoolerBox';
  coolerGroup.position.set(2.50, deckY, -0.22);
  fishingGearGroup.add(coolerGroup);

  const coolerBody = addMesh(
    coolerGroup,
    new THREE.BoxGeometry(0.56, 0.42, 0.86),
    coolerOrangeMat,
    'fishingGear',
    'CoolerOrangeBody',
    22
  );
  coolerBody.position.y = 0.21;

  const coolerLid = addMesh(
    coolerGroup,
    new THREE.BoxGeometry(0.60, 0.085, 0.90),
    coolerWhiteMat,
    'fishingGear',
    'CoolerWhiteLid',
    22
  );
  coolerLid.position.y = 0.455;

  // Front white cooler latches & side grab handles
  for (const lz of [-0.22, 0.22]) {
    const latch = addMesh(
      coolerGroup,
      new THREE.BoxGeometry(0.04, 0.09, 0.07),
      coolerWhiteMat,
      'fishingGear',
      'CoolerLatch',
      22
    );
    latch.position.set(-0.29, 0.40, lz);
  }
  for (const side of [1, -1] as const) {
    const handle = addMesh(
      coolerGroup,
      new THREE.BoxGeometry(0.22, 0.045, 0.05),
      coolerWhiteMat,
      'fishingGear',
      `CoolerHandle_${side > 0 ? 'Port' : 'Stbd'}`,
      22
    );
    handle.position.set(0, 0.34, side * 0.45);
  }

  // 5D. Wooden Tackle & Bait Crate (just aft of wheelhouse on starboard deck: x = 0.22, z = -0.70)
  const crateGroup = new THREE.Group();
  crateGroup.name = 'TackleAndBaitCrate';
  crateGroup.position.set(0.22, deckY, -0.70);
  crateGroup.rotation.y = 0.06;
  fishingGearGroup.add(crateGroup);

  // Hollow slatted crate walls so you can see the colorful lures & bait boxes inside!
  const crateW = 0.56;
  const crateH = 0.34;
  const crateD = 0.42;
  const crateFloor = addMesh(
    crateGroup,
    new THREE.BoxGeometry(crateW, 0.04, crateD),
    crateTrimMat,
    'fishingGear',
    'TackleCrateBottom',
    24
  );
  crateFloor.position.y = 0.02;

  for (const side of [1, -1] as const) {
    const longWall = addMesh(
      crateGroup,
      new THREE.BoxGeometry(crateW, crateH, 0.04),
      crateWoodMat,
      'fishingGear',
      `TackleCrateWallLong_${side > 0 ? 'A' : 'B'}`,
      24
    );
    longWall.position.set(0, crateH / 2, side * (crateD / 2 - 0.02));
  }
  for (const side of [1, -1] as const) {
    const endWall = addMesh(
      crateGroup,
      new THREE.BoxGeometry(0.04, crateH, crateD - 0.04),
      crateWoodMat,
      'fishingGear',
      `TackleCrateWallEnd_${side > 0 ? 'A' : 'B'}`,
      24
    );
    endWall.position.set(side * (crateW / 2 - 0.02), crateH / 2, 0);
  }

  // Corner wooden reinforcing posts
  for (const cx of [-crateW / 2 + 0.03, crateW / 2 - 0.03]) {
    for (const cz of [-crateD / 2 + 0.03, crateD / 2 - 0.03]) {
      const post = addMesh(
        crateGroup,
        new THREE.BoxGeometry(0.055, crateH + 0.02, 0.055),
        crateTrimMat,
        'fishingGear',
        'TackleCrateCornerPost',
        24
      );
      post.position.set(cx, crateH / 2, cz);
    }
  }

  // Colorful tackle trays, bait cans & bobbers nestled inside the crate
  const tray1 = addMesh(crateGroup, new THREE.BoxGeometry(0.24, 0.14, 0.18), lureRedMat, 'fishingGear', 'TackleBoxRed', 24);
  tray1.position.set(-0.11, 0.14, -0.06);
  tray1.rotation.y = 0.12;

  const tray2 = addMesh(
    crateGroup,
    new THREE.BoxGeometry(0.22, 0.12, 0.16),
    lureTealMat,
    'fishingGear',
    'TackleBoxTeal',
    24
  );
  tray2.position.set(0.12, 0.12, 0.06);
  tray2.rotation.y = -0.18;

  const baitJar = addMesh(
    crateGroup,
    new THREE.CylinderGeometry(0.065, 0.065, 0.16, 8),
    lureYellowMat,
    'fishingGear',
    'BaitJar',
    24
  );
  baitJar.position.set(0.11, 0.15, -0.09);

  const bobber = addMesh(
    crateGroup,
    new THREE.SphereGeometry(0.052, 8, 8),
    lureRedMat,
    'fishingGear',
    'TackleBobber',
    0
  );
  bobber.position.set(-0.12, 0.24, 0.09);

  const dispose = () => {
    for (const item of disposables) {
      item.dispose();
    }
  };

  return {
    root,
    exportRoot,
    wheelhouseExportRoot: wheelhouseGroup,
    gearExportRoot: fishingGearGroup,
    guideGroup,
    pivots: {
      propeller: propellerPivot,
      rudderAssembly,
      steeringWheel,
      throttleLever,
      netWinchDrum,
      rodForward,
      rodAft,
      spotlightMat,
      beaconMat,
      sonarMat,
      smokePuffs,
    },
    explodables,
    partMaterials,
    edgeMeshes,
    stats: {
      partCount,
      triangleCount: Math.round(triangleCount),
      seatingCapacity: '3 Players',
      speedRating: '26 SPS',
    },
    dispose,
  };
}
