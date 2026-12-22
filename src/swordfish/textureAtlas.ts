import * as THREE from 'three';
import type { AtlasRegion } from './types';

/** Logical pixel grid resolution (Minecraft/Roblox 16px-per-block fidelity) */
export const ATLAS_GRID_SIZE = 128;
/** Upscaled crisp output resolution (4x nearest-neighbor for crisp PNG inspection & export) */
export const ATLAS_PIXEL_SCALE = 4;
export const ATLAS_CANVAS_SIZE = ATLAS_GRID_SIZE * ATLAS_PIXEL_SCALE;

export interface SwordfishTextureBundle {
  diffuseMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  diffuseCanvas: HTMLCanvasElement;
  previewDataUrl: string;
  dispose: () => void;
}

/**
 * Exact non-overlapping pixel regions inside the 128x128 logical pixel-art atlas.
 * Every 3D cuboid face maps cleanly to one of these regions so the exported GLB/OBJ
 * uses a single portable, distortion-free pixel-art atlas.
 */
export const ATLAS_REGIONS = {
  // Row 0: Head & Gill Plates (y: 0..24)
  headFront: { id: 'headFront', label: 'Head Front & Eyes', partId: 'head', x: 0, y: 0, w: 16, h: 16 },
  headSide: { id: 'headSide', label: 'Gill Plate & Eye', partId: 'head', x: 18, y: 0, w: 16, h: 16 },
  headTop: { id: 'headTop', label: 'Head Dorsal Crown', partId: 'head', x: 36, y: 0, w: 16, h: 16 },
  headBottom: { id: 'headBottom', label: 'Chin & Throat', partId: 'head', x: 54, y: 0, w: 16, h: 16 },
  headBack: { id: 'headBack', label: 'Head Collar Cap', partId: 'head', x: 72, y: 0, w: 16, h: 16 },

  // Row 1: Sword Bill & Lower Jaw (y: 18..36)
  billTop: { id: 'billTop', label: 'Sword Bill Top', partId: 'bill', x: 0, y: 18, w: 32, h: 8 },
  billSide: { id: 'billSide', label: 'Sword Bill Side', partId: 'bill', x: 34, y: 18, w: 32, h: 8 },
  billBottom: { id: 'billBottom', label: 'Sword Bill Belly', partId: 'bill', x: 68, y: 18, w: 32, h: 8 },
  jawSide: { id: 'jawSide', label: 'Lower Jaw Side', partId: 'bill', x: 102, y: 18, w: 16, h: 8 },
  jawBottom: { id: 'jawBottom', label: 'Lower Jaw Underside', partId: 'bill', x: 102, y: 28, w: 16, h: 8 },

  // Row 2: Main Torso (y: 28..64)
  torsoFlankMain: { id: 'torsoFlankMain', label: 'Torso Flank (X-Scar)', partId: 'torso', x: 0, y: 28, w: 28, h: 18 },
  torsoFlankAft: { id: 'torsoFlankAft', label: 'Aft Flank (Slashes)', partId: 'torso', x: 30, y: 28, w: 24, h: 18 },
  torsoFlankFront: { id: 'torsoFlankFront', label: 'Shoulder Flank', partId: 'torso', x: 56, y: 28, w: 20, h: 18 },
  torsoTop: { id: 'torsoTop', label: 'Dorsal Scale Mosaic', partId: 'torso', x: 0, y: 48, w: 36, h: 16 },
  torsoBottom: { id: 'torsoBottom', label: 'Pearl Ventral Belly', partId: 'torso', x: 38, y: 48, w: 36, h: 16 },
  torsoCap: { id: 'torsoCap', label: 'Hull Cross-Section', partId: 'torso', x: 78, y: 48, w: 16, h: 16 },

  // Row 3: Rear Body & Tail Peduncle (y: 66..92)
  rearSide: { id: 'rearSide', label: 'Rear Taper Flank', partId: 'rear', x: 0, y: 66, w: 24, h: 14 },
  rearTop: { id: 'rearTop', label: 'Rear Dorsal Scales', partId: 'rear', x: 26, y: 66, w: 24, h: 12 },
  rearBottom: { id: 'rearBottom', label: 'Rear Belly Taper', partId: 'rear', x: 52, y: 66, w: 24, h: 12 },
  peduncleSide: { id: 'peduncleSide', label: 'Tail Peduncle Keel', partId: 'rear', x: 78, y: 66, w: 20, h: 12 },

  // Row 4: Fins & Tail Silhouette Plates (y: 84..126)
  dorsalFin: { id: 'dorsalFin', label: 'Dorsal Sail Blade', partId: 'fins', x: 0, y: 84, w: 26, h: 24 },
  pectoralFin: { id: 'pectoralFin', label: 'Pectoral Wing Plate', partId: 'fins', x: 28, y: 84, w: 26, h: 16 },
  tailLobe: { id: 'tailLobe', label: 'Forked Tail Blade', partId: 'fins', x: 56, y: 84, w: 26, h: 24 },
  tailHub: { id: 'tailHub', label: 'Tail Base Band', partId: 'fins', x: 84, y: 84, w: 16, h: 16 },
  smallFin: { id: 'smallFin', label: 'Pelvic & Anal Fins', partId: 'fins', x: 102, y: 84, w: 16, h: 16 },
} as const satisfies Record<string, AtlasRegion>;

export type AtlasRegionKey = keyof typeof ATLAS_REGIONS;

export const ATLAS_REGION_LIST: AtlasRegion[] = Object.values(ATLAS_REGIONS);

/** Curated Giant Swordfish Titan Series color palette extracted directly from the model sheet */
export const SWORDFISH_PALETTE = {
  inkDark: '#162333',
  navyDeep: '#1E3148',
  navyMid: '#284260',
  slateBlue: '#355679',
  steelMid: '#496E92',
  steelLight: '#688DAF',
  tealDeep: '#3E868C',
  tealMid: '#58A7A6',
  tealBright: '#82C9C5',
  tealPale: '#B4DFDB',
  bellyMid: '#CFD7DC',
  bellyLight: '#E5E9EC',
  bellyBright: '#F3F5F6',
  scarDark: '#5A636E',
  scarLight: '#9AA3AC',
  eyeOuter: '#22D3EE',
  eyeCore: '#9BF9FF',
  eyeGlint: '#FFFFFF',
};

/** Deterministic hash for authentic Minecraft-style pixel dither variation */
function hash2d(x: number, y: number, seed = 17): number {
  let n = Math.imul(x + 37, 374761393) + Math.imul(y + 13, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

class PixelPainter {
  private diffCtx: CanvasRenderingContext2D;
  private roughCtx: CanvasRenderingContext2D;
  private emisCtx: CanvasRenderingContext2D;

  constructor(
    diffCtx: CanvasRenderingContext2D,
    roughCtx: CanvasRenderingContext2D,
    emisCtx: CanvasRenderingContext2D
  ) {
    this.diffCtx = diffCtx;
    this.roughCtx = roughCtx;
    this.emisCtx = emisCtx;
  }

  px(x: number, y: number, color: string, roughness = 0.62, emissive?: string) {
    if (x < 0 || y < 0 || x >= ATLAS_GRID_SIZE || y >= ATLAS_GRID_SIZE) return;
    this.diffCtx.fillStyle = color;
    this.diffCtx.fillRect(x, y, 1, 1);

    const rVal = Math.max(0, Math.min(255, Math.round(roughness * 255)));
    this.roughCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
    this.roughCtx.fillRect(x, y, 1, 1);

    if (emissive) {
      this.emisCtx.fillStyle = emissive;
      this.emisCtx.fillRect(x, y, 1, 1);
    }
  }

  fillRect(x: number, y: number, w: number, h: number, color: string, roughness = 0.62) {
    this.diffCtx.fillStyle = color;
    this.diffCtx.fillRect(x, y, w, h);
    const rVal = Math.max(0, Math.min(255, Math.round(roughness * 255)));
    this.roughCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
    this.roughCtx.fillRect(x, y, w, h);
  }

  /** Paints a rich checkered/dithered dorsal navy scale texture */
  dorsalScales(rx: number, ry: number, rw: number, rh: number, seed = 1) {
    const P = SWORDFISH_PALETTE;
    for (let dy = 0; dy < rh; dy++) {
      for (let dx = 0; dx < rw; dx++) {
        const edgeDist = Math.min(dx, dy, rw - 1 - dx, rh - 1 - dy);
        const h = hash2d(dx, dy, seed);
        const checker = (dx + dy) % 2 === 0;
        let col = P.navyMid;
        let rough = 0.64;

        if (edgeDist === 0) {
          col = h > 0.45 ? P.inkDark : P.navyDeep;
          rough = 0.72;
        } else if (h < 0.22) {
          col = P.navyDeep;
          rough = 0.68;
        } else if (h < 0.62) {
          col = checker ? P.navyMid : P.slateBlue;
          rough = 0.6;
        } else if (h < 0.88) {
          col = P.slateBlue;
          rough = 0.56;
        } else {
          col = P.steelMid;
          rough = 0.5;
        }
        this.px(rx + dx, ry + dy, col, rough);
      }
    }
  }

  /** Paints a crisp pearl-white ventral belly with gentle perimeter pixel shading */
  pearlBelly(rx: number, ry: number, rw: number, rh: number, seed = 2) {
    const P = SWORDFISH_PALETTE;
    for (let dy = 0; dy < rh; dy++) {
      for (let dx = 0; dx < rw; dx++) {
        const edgeDist = Math.min(dx, dy, rw - 1 - dx, rh - 1 - dy);
        const h = hash2d(dx, dy, seed);
        let col = P.bellyLight;
        let rough = 0.48;
        if (edgeDist === 0) {
          col = h > 0.4 ? P.steelLight : P.bellyMid;
          rough = 0.58;
        } else if (edgeDist === 1) {
          col = h > 0.5 ? P.bellyMid : P.bellyLight;
          rough = 0.52;
        } else {
          col = h > 0.55 ? P.bellyBright : P.bellyLight;
          rough = 0.44;
        }
        this.px(rx + dx, ry + dy, col, rough);
      }
    }
  }

  /** Paints the iconic Giant Swordfish flank gradient: navy dorsal → iridescent teal stripe → pearl belly */
  flankGradient(rx: number, ry: number, rw: number, rh: number, seed = 3, topBias = 0.44) {
    const P = SWORDFISH_PALETTE;
    for (let dy = 0; dy < rh; dy++) {
      const t = dy / Math.max(1, rh - 1);
      for (let dx = 0; dx < rw; dx++) {
        const h = hash2d(dx, dy, seed);
        const wave = Math.sin((dx / rw) * Math.PI * 2 + seed) * 0.03;
        const v = t + wave + (h - 0.5) * 0.07;
        let col = P.navyMid;
        let rough = 0.6;

        if (dy === 0) {
          col = h > 0.5 ? P.inkDark : P.navyDeep;
          rough = 0.7;
        } else if (v < topBias * 0.55) {
          col = h < 0.35 ? P.navyDeep : P.navyMid;
          rough = 0.64;
        } else if (v < topBias) {
          col = h < 0.45 ? P.slateBlue : P.steelMid;
          rough = 0.56;
        } else if (v < topBias + 0.11) {
          // Teal dorsal transition
          col = h < 0.4 ? P.tealDeep : P.tealMid;
          rough = 0.36;
        } else if (v < topBias + 0.21) {
          // Iridescent cyan-teal lateral band
          col = h < 0.45 ? P.tealBright : P.tealPale;
          rough = 0.3;
        } else if (v < topBias + 0.34) {
          // Upper silver-white transition
          col = h < 0.45 ? P.bellyMid : P.bellyLight;
          rough = 0.44;
        } else if (dy === rh - 1) {
          col = P.bellyMid;
          rough = 0.52;
        } else {
          col = h > 0.4 ? P.bellyBright : P.bellyLight;
          rough = 0.46;
        }
        this.px(rx + dx, ry + dy, col, rough);
      }
    }
  }
}

/** Paint all 128x128 logical pixels for diffuse, roughness, and cyan eye emissive maps */
function paintSwordfishAtlas(
  diffCtx: CanvasRenderingContext2D,
  roughCtx: CanvasRenderingContext2D,
  emisCtx: CanvasRenderingContext2D
) {
  const P = SWORDFISH_PALETTE;
  const g = new PixelPainter(diffCtx, roughCtx, emisCtx);

  // Neutral slate base across unused padding
  g.fillRect(0, 0, ATLAS_GRID_SIZE, ATLAS_GRID_SIZE, '#24374D', 0.65);
  emisCtx.fillStyle = '#000000';
  emisCtx.fillRect(0, 0, ATLAS_GRID_SIZE, ATLAS_GRID_SIZE);

  // ---------------------------------------------------------------------------
  // 1) HEAD & GILL PLATES
  // ---------------------------------------------------------------------------
  // Head Front (16x16): Fierce brow ridge, glowing cyan eyes, arched mouth line, pearl chin
  {
    const { x, y, w, h } = ATLAS_REGIONS.headFront;
    g.flankGradient(x, y, w, h, 11, 0.46);

    // Dark armored brow crest across upper forehead
    for (let dx = 0; dx < w; dx++) {
      g.px(x + dx, y + 0, P.inkDark, 0.72);
      g.px(x + dx, y + 1, dx % 2 === 0 ? P.navyDeep : P.navyMid, 0.66);
      g.px(x + dx, y + 2, dx > 3 && dx < 12 ? P.navyDeep : P.slateBlue, 0.62);
    }
    // Central brow V-ridge pointing toward sword bill root
    for (let dx = 5; dx <= 10; dx++) {
      g.px(x + dx, y + 4, P.navyDeep, 0.65);
      g.px(x + dx, y + 5, P.inkDark, 0.68);
    }
    g.px(x + 7, y + 6, P.navyDeep, 0.65);
    g.px(x + 8, y + 6, P.navyDeep, 0.65);

    // Glowing Cyan Eyes (left & right corners of face, matching model sheet Panel 1)
    const drawEye = (ex: number, ey: number, flip: boolean) => {
      // Dark eye socket shadow
      g.fillRect(ex - 1, ey - 1, 5, 4, P.inkDark, 0.6);
      // Glowing cyan sclera + bright core + white glint
      g.px(ex, ey, P.eyeOuter, 0.15, P.eyeOuter);
      g.px(ex + 1, ey, P.eyeCore, 0.12, P.eyeCore);
      g.px(ex + 2, ey, P.eyeOuter, 0.15, P.eyeOuter);
      g.px(ex, ey + 1, P.eyeCore, 0.12, P.eyeCore);
      g.px(ex + 1, ey + 1, P.eyeGlint, 0.1, P.eyeCore);
      g.px(ex + 2, ey + 1, P.eyeOuter, 0.15, P.eyeOuter);
      // Fierce angled brow pixel above inner eye corner
      g.px(flip ? ex : ex + 2, ey - 1, P.inkDark, 0.7);
      g.px(flip ? ex : ex + 2, ey, P.navyDeep, 0.55);
    };
    drawEye(x + 2, y + 5, false);
    drawEye(x + 11, y + 5, true);

    // Distinctive arched mouth line across lower face
    const mouthY = [10, 10, 9, 9, 8, 8, 8, 8, 8, 8, 8, 8, 9, 9, 10, 10];
    for (let dx = 1; dx < w - 1; dx++) {
      g.px(x + dx, y + mouthY[dx], P.inkDark, 0.72);
      g.px(x + dx, y + mouthY[dx] + 1, P.steelLight, 0.55);
    }
    // Pale white lower chin below mouth
    for (let dy = 11; dy < h - 1; dy++) {
      for (let dx = 2; dx < w - 2; dx++) {
        g.px(x + dx, y + dy, (dx + dy) % 2 === 0 ? P.bellyBright : P.bellyLight, 0.45);
      }
    }
  }

  // Head Side / Gill Plate (16x16): Front eye corner + 3 curved dark gill slits
  {
    const { x, y, w, h } = ATLAS_REGIONS.headSide;
    g.flankGradient(x, y, w, h, 14, 0.44);

    // Side profile of the glowing cyan eye near front (dx = 2..4)
    g.fillRect(x + 1, y + 4, 5, 4, P.inkDark, 0.65);
    g.px(x + 2, y + 5, P.eyeOuter, 0.15, P.eyeOuter);
    g.px(x + 3, y + 5, P.eyeGlint, 0.1, P.eyeCore);
    g.px(x + 4, y + 5, P.eyeOuter, 0.15, P.eyeOuter);
    g.px(x + 2, y + 6, P.eyeCore, 0.12, P.eyeCore);
    g.px(x + 3, y + 6, P.eyeOuter, 0.15, P.eyeOuter);
    g.px(x + 4, y + 6, P.tealDeep, 0.4);

    // Three curved gill slits matching Panel 1
    const gillOffsets = [9, 11, 13];
    for (const gx of gillOffsets) {
      for (let dy = 5; dy <= 12; dy++) {
        const curve = dy === 5 || dy === 12 ? -1 : 0;
        g.px(x + gx + curve, y + dy, P.inkDark, 0.76);
        if (gx + curve + 1 < w) {
          g.px(x + gx + curve + 1, y + dy, P.steelLight, 0.52);
        }
      }
    }
  }

  // Head Top (16x16): Deep checkered armor scales
  {
    const { x, y, w, h } = ATLAS_REGIONS.headTop;
    g.dorsalScales(x, y, w, h, 19);
    // Subtle center spine line
    for (let dx = 0; dx < w; dx++) {
      g.px(x + dx, y + 7, P.inkDark, 0.7);
      g.px(x + dx, y + 8, P.navyDeep, 0.68);
    }
  }

  // Head Bottom (16x16): Clean ivory throat
  {
    const { x, y, w, h } = ATLAS_REGIONS.headBottom;
    g.pearlBelly(x, y, w, h, 21);
  }

  // Head Back Collar (16x16)
  {
    const { x, y, w, h } = ATLAS_REGIONS.headBack;
    g.flankGradient(x, y, w, h, 23, 0.5);
  }

  // ---------------------------------------------------------------------------
  // 2) SWORD BILL & LOWER JAW
  // ---------------------------------------------------------------------------
  // Bill Top (32x8): Sleek stepped metallic steel-blue blade with central highlight ridge
  {
    const { x, y, w, h } = ATLAS_REGIONS.billTop;
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const edge = dy === 0 || dy === h - 1;
        const center = dy === 3 || dy === 4;
        const tipRatio = dx / w;
        let col = P.slateBlue;
        let rough = 0.36;
        if (edge) {
          col = P.inkDark;
          rough = 0.55;
        } else if (center) {
          col = tipRatio > 0.55 ? P.steelLight : P.steelMid;
          rough = 0.28;
        } else {
          col = hash2d(dx, dy, 31) > 0.5 ? P.navyMid : P.slateBlue;
          rough = 0.4;
        }
        g.px(x + dx, y + dy, col, rough);
      }
    }
  }

  // Bill Side (32x8): Dark navy dorsal edge, metallic slate core, pale silver lower edge
  {
    const { x, y, w, h } = ATLAS_REGIONS.billSide;
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const hVal = hash2d(dx, dy, 34);
        let col = P.slateBlue;
        let rough = 0.35;
        if (dy === 0) {
          col = P.inkDark;
          rough = 0.52;
        } else if (dy <= 2) {
          col = hVal > 0.4 ? P.navyMid : P.slateBlue;
          rough = 0.42;
        } else if (dy <= 4) {
          col = hVal > 0.5 ? P.steelLight : P.steelMid;
          rough = 0.28;
        } else if (dy === 5) {
          col = P.tealBright;
          rough = 0.26;
        } else {
          col = dy === h - 1 ? P.bellyMid : P.bellyBright;
          rough = 0.38;
        }
        g.px(x + dx, y + dy, col, rough);
      }
    }
  }

  // Bill Bottom (32x8): Bright pearl-silver underside with dark rim
  {
    const { x, y, w, h } = ATLAS_REGIONS.billBottom;
    g.pearlBelly(x, y, w, h, 37);
    for (let dx = 0; dx < w; dx++) {
      g.px(x + dx, y, P.steelMid, 0.45);
      g.px(x + dx, y + h - 1, P.steelMid, 0.45);
    }
  }

  // Lower Jaw Side (16x8)
  {
    const { x, y, w, h } = ATLAS_REGIONS.jawSide;
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        let col = P.bellyLight;
        if (dy === 0) col = P.inkDark;
        else if (dy === 1) col = P.slateBlue;
        else if (dy === 2) col = P.steelLight;
        else if (dy === h - 1) col = P.bellyMid;
        g.px(x + dx, y + dy, col, dy <= 1 ? 0.6 : 0.45);
      }
    }
  }

  // Lower Jaw Underside (16x8)
  {
    const { x, y, w, h } = ATLAS_REGIONS.jawBottom;
    g.pearlBelly(x, y, w, h, 41);
  }

  // ---------------------------------------------------------------------------
  // 3) MAIN TORSO (WITH SIGNATURE X-SCAR & SLASH SCARS FROM MODEL SHEET PANEL 3)
  // ---------------------------------------------------------------------------
  // Main Central Flank (28x18) — featuring the large iconic X battle scar!
  {
    const { x, y, w, h } = ATLAS_REGIONS.torsoFlankMain;
    g.flankGradient(x, y, w, h, 51, 0.44);

    // Draw pixelated "X" battle scar right across the central flank (matching Panel 3!)
    for (let i = -4; i <= 4; i++) {
      // Diagonal 1 (\)
      const sx1 = x + 14 + i;
      const sy1 = y + 9 + i;
      g.px(sx1, sy1, P.scarDark, 0.78);
      g.px(sx1 + 1, sy1, P.scarLight, 0.55);

      // Diagonal 2 (/)
      const sx2 = x + 14 + i;
      const sy2 = y + 9 - i;
      g.px(sx2, sy2, P.scarDark, 0.78);
      g.px(sx2, sy2 + 1, P.scarLight, 0.55);
    }
    // Scar intersection highlight
    g.px(x + 14, y + 9, P.scarDark, 0.8);
    g.px(x + 15, y + 9, P.bellyMid, 0.55);
  }

  // Aft Torso Flank (24x18) — featuring the two parallel diagonal slash scars!
  {
    const { x, y, w, h } = ATLAS_REGIONS.torsoFlankAft;
    g.flankGradient(x, y, w, h, 53, 0.44);

    // Slash 1 (upper diagonal)
    for (let i = 0; i < 6; i++) {
      g.px(x + 6 + Math.floor(i * 0.7), y + 5 + i, P.scarDark, 0.78);
      g.px(x + 7 + Math.floor(i * 0.7), y + 5 + i, P.scarLight, 0.55);
    }
    // Slash 2 (lower rear diagonal)
    for (let i = 0; i < 6; i++) {
      g.px(x + 14 + Math.floor(i * 0.7), y + 8 + i, P.scarDark, 0.78);
      g.px(x + 15 + Math.floor(i * 0.7), y + 8 + i, P.scarLight, 0.55);
    }
  }

  // Front Shoulder Flank (20x18)
  {
    const { x, y, w, h } = ATLAS_REGIONS.torsoFlankFront;
    g.flankGradient(x, y, w, h, 57, 0.45);
  }

  // Torso Top (36x16): Deep navy pixel scale pattern with dorsal fin mount slot detail
  {
    const { x, y, w, h } = ATLAS_REGIONS.torsoTop;
    g.dorsalScales(x, y, w, h, 61);
    // Subtle dark spine ridge along centerline
    for (let dx = 2; dx < w - 2; dx++) {
      g.px(x + dx, y + 7, P.inkDark, 0.72);
      g.px(x + dx, y + 8, dx % 3 === 0 ? P.inkDark : P.navyDeep, 0.7);
    }
  }

  // Torso Bottom (36x16): Crisp pearl belly with soft border pixels
  {
    const { x, y, w, h } = ATLAS_REGIONS.torsoBottom;
    g.pearlBelly(x, y, w, h, 67);
  }

  // Torso End Cap (16x16)
  {
    const { x, y, w, h } = ATLAS_REGIONS.torsoCap;
    g.flankGradient(x, y, w, h, 71, 0.46);
  }

  // ---------------------------------------------------------------------------
  // 4) REAR BODY & TAIL PEDUNCLE
  // ---------------------------------------------------------------------------
  {
    const { x, y, w, h } = ATLAS_REGIONS.rearSide;
    g.flankGradient(x, y, w, h, 73, 0.46);
  }
  {
    const { x, y, w, h } = ATLAS_REGIONS.rearTop;
    g.dorsalScales(x, y, w, h, 79);
  }
  {
    const { x, y, w, h } = ATLAS_REGIONS.rearBottom;
    g.pearlBelly(x, y, w, h, 83);
  }
  {
    const { x, y, w, h } = ATLAS_REGIONS.peduncleSide;
    g.flankGradient(x, y, w, h, 89, 0.48);
    // Horizontal dark lateral keel line along peduncle center
    for (let dx = 0; dx < w; dx++) {
      g.px(x + dx, y + Math.floor(h / 2), P.inkDark, 0.65);
    }
  }

  // ---------------------------------------------------------------------------
  // 5) FINS & TAIL SILHOUETTE PLATES
  // ---------------------------------------------------------------------------
  // Dorsal Sail Fin (26x24): Dark navy leading edge, vertical ribbed fin rays, steel-blue shading
  {
    const { x, y, w, h } = ATLAS_REGIONS.dorsalFin;
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const hVal = hash2d(dx, dy, 97);
        const leadingEdge = dx <= 2 || dy === 0;
        const trailingEdge = dx >= w - 2;
        const rib = (dx + Math.floor(dy * 0.25)) % 3 === 0;
        let col = P.slateBlue;
        let rough = 0.56;
        if (leadingEdge) {
          col = dx === 0 ? P.inkDark : P.navyDeep;
          rough = 0.68;
        } else if (trailingEdge) {
          col = P.steelLight;
          rough = 0.5;
        } else if (rib) {
          col = hVal > 0.45 ? P.navyMid : P.navyDeep;
          rough = 0.62;
        } else {
          col = hVal > 0.55 ? P.steelMid : P.slateBlue;
          rough = 0.52;
        }
        g.px(x + dx, y + dy, col, rough);
      }
    }
  }

  // Pectoral Wing Plate (26x16): Dark navy leading edge fading to silver-blue tips
  {
    const { x, y, w, h } = ATLAS_REGIONS.pectoralFin;
    for (let dy = 0; dy < h; dy++) {
      const tipT = dy / Math.max(1, h - 1);
      for (let dx = 0; dx < w; dx++) {
        const hVal = hash2d(dx, dy, 101);
        let col = P.slateBlue;
        let rough = 0.5;
        if (dx === 0 || dx === 1) {
          col = P.inkDark;
          rough = 0.66;
        } else if (tipT < 0.35) {
          col = hVal > 0.45 ? P.navyDeep : P.navyMid;
          rough = 0.6;
        } else if (tipT < 0.72) {
          col = hVal > 0.5 ? P.slateBlue : P.steelMid;
          rough = 0.5;
        } else {
          col = hVal > 0.5 ? P.steelLight : P.bellyMid;
          rough = 0.42;
        }
        g.px(x + dx, y + dy, col, rough);
      }
    }
  }

  // Forked Caudal Tail Lobe (26x24): Sweeping dark navy leading edge & striped fin rays
  {
    const { x, y, w, h } = ATLAS_REGIONS.tailLobe;
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const hVal = hash2d(dx, dy, 103);
        const ray = (dy % 3 === 0);
        let col = P.navyMid;
        let rough = 0.58;
        if (dx === 0 || dy === 0 || dy === h - 1) {
          col = P.inkDark;
          rough = 0.7;
        } else if (dx <= 3) {
          col = P.navyDeep;
          rough = 0.64;
        } else if (ray) {
          col = hVal > 0.45 ? P.slateBlue : P.steelMid;
          rough = 0.52;
        } else {
          col = hVal > 0.5 ? P.navyMid : P.slateBlue;
          rough = 0.58;
        }
        g.px(x + dx, y + dy, col, rough);
      }
    }
  }

  // Tail Base Hub (16x16): Continues white & teal horizontal stripe cleanly into tail fork (Panel 5!)
  {
    const { x, y, w, h } = ATLAS_REGIONS.tailHub;
    for (let dy = 0; dy < h; dy++) {
      const distCenter = Math.abs(dy - (h - 1) / 2);
      for (let dx = 0; dx < w; dx++) {
        let col = P.navyDeep;
        let rough = 0.6;
        if (distCenter <= 1.8) {
          col = dx % 2 === 0 ? P.bellyBright : P.bellyLight;
          rough = 0.42;
        } else if (distCenter <= 3.2) {
          col = P.tealBright;
          rough = 0.32;
        } else if (distCenter <= 4.5) {
          col = P.tealDeep;
          rough = 0.42;
        } else {
          col = hash2d(dx, dy, 107) > 0.4 ? P.navyMid : P.navyDeep;
          rough = 0.64;
        }
        g.px(x + dx, y + dy, col, rough);
      }
    }
  }

  // Small Pelvic & Anal Fins (16x16)
  {
    const { x, y, w, h } = ATLAS_REGIONS.smallFin;
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const hVal = hash2d(dx, dy, 109);
        let col = P.slateBlue;
        if (dx === 0 || dy === 0) col = P.inkDark;
        else if (dy > h - 4) col = P.steelLight;
        else col = hVal > 0.5 ? P.navyMid : P.slateBlue;
        g.px(x + dx, y + dy, col, 0.55);
      }
    }
  }
}

/** Upscale 128x128 logical pixel canvas to crisp 512x512 nearest-neighbor canvas */
function upscalePixelCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = ATLAS_CANVAS_SIZE;
  out.height = ATLAS_CANVAS_SIZE;
  const ctx = out.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0, ATLAS_CANVAS_SIZE, ATLAS_CANVAS_SIZE);
  return out;
}

/**
 * Generates the complete procedural crisp Minecraft-style Giant Swordfish texture atlas bundle
 * (diffuse sRGB albedo + linear roughness + glowing cyan eye emissive map).
 */
export function createSwordfishTextureBundle(maxAnisotropy = 4): SwordfishTextureBundle {
  const diffSmall = document.createElement('canvas');
  diffSmall.width = ATLAS_GRID_SIZE;
  diffSmall.height = ATLAS_GRID_SIZE;
  const roughSmall = document.createElement('canvas');
  roughSmall.width = ATLAS_GRID_SIZE;
  roughSmall.height = ATLAS_GRID_SIZE;
  const emisSmall = document.createElement('canvas');
  emisSmall.width = ATLAS_GRID_SIZE;
  emisSmall.height = ATLAS_GRID_SIZE;

  const diffCtx = diffSmall.getContext('2d')!;
  const roughCtx = roughSmall.getContext('2d')!;
  const emisCtx = emisSmall.getContext('2d')!;

  paintSwordfishAtlas(diffCtx, roughCtx, emisCtx);

  const diffuseCanvas = upscalePixelCanvas(diffSmall);
  const roughnessCanvas = upscalePixelCanvas(roughSmall);
  const emissiveCanvas = upscalePixelCanvas(emisSmall);

  const configurePixelTex = (canvas: HTMLCanvasElement, isSRGB: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = Math.min(maxAnisotropy, 8);
    tex.needsUpdate = true;
    return tex;
  };

  const diffuseMap = configurePixelTex(diffuseCanvas, true);
  const roughnessMap = configurePixelTex(roughnessCanvas, false);
  const emissiveMap = configurePixelTex(emissiveCanvas, true);

  const previewDataUrl = diffuseCanvas.toDataURL('image/png');

  return {
    diffuseMap,
    roughnessMap,
    emissiveMap,
    diffuseCanvas,
    previewDataUrl,
    dispose: () => {
      diffuseMap.dispose();
      roughnessMap.dispose();
      emissiveMap.dispose();
    },
  };
}
