import * as THREE from 'three';
import { SERPENT_FISH_PALETTE } from './types';

export interface SerpentFishTextureBank {
  dorsalArmor: THREE.CanvasTexture;
  dorsalEmissive: THREE.CanvasTexture;
  finMembrane: THREE.CanvasTexture;
  finEmissive: THREE.CanvasTexture;
  ventralPlate: THREE.CanvasTexture;
  dispose: () => void;
}

function makeSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Generates crisp blocky Roblox-style procedural scale armor, bioluminescent cyan pixel spots,
 * webbed cyan fin membrane textures, and segmented metallic-pale ventral plates matching the Master Sheet.
 */
export function createSerpentFishTextures(maxAnisotropy: number): SerpentFishTextureBank {
  const aniso = Math.min(Math.max(maxAnisotropy, 1), 8);

  // 1. Dorsal Teal Scale Armor + matching Bioluminescent Cyan Emissive Map (256x256 crisp pixel grid)
  const armorCanvas = document.createElement('canvas');
  armorCanvas.width = 256;
  armorCanvas.height = 256;
  const actx = armorCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = 256;
  emCanvas.height = 256;
  const ectx = emCanvas.getContext('2d')!;

  actx.fillStyle = SERPENT_FISH_PALETTE.deepTeal;
  actx.fillRect(0, 0, 256, 256);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 256, 256);

  const rand = makeSeededRandom(964207);
  const cell = 16;

  // Armored blocky scale pixel tiles with subtle beveled seams
  for (let gx = 0; gx < 16; gx++) {
    for (let gy = 0; gy < 16; gy++) {
      const x = gx * cell;
      const y = gy * cell;
      const r = rand();
      let fill = '#2D6272';
      if (r < 0.22) fill = '#234D5B';
      else if (r < 0.44) fill = '#357283';
      else if (r < 0.56) fill = '#1E3C49';
      actx.fillStyle = fill;
      actx.fillRect(x, y, cell, cell);

      // Crisp dark scale border bevel
      actx.strokeStyle = 'rgba(14, 28, 36, 0.42)';
      actx.lineWidth = 1.5;
      actx.strokeRect(x + 0.75, y + 0.75, cell - 1.5, cell - 1.5);

      // Subtle top-left specular bevel highlight on armor tile
      actx.fillStyle = 'rgba(130, 215, 232, 0.08)';
      actx.fillRect(x + 2, y + 2, cell - 4, 2);
    }
  }

  // Scattered blocky Bioluminescent Cyan scale clusters (faithful to Side, Top, and 3/4 sheet views!)
  const bioSpots: Array<[number, number, number, number]> = [
    [2, 2, 1, 1],
    [3, 2, 1, 1],
    [6, 4, 1, 1],
    [10, 3, 2, 1],
    [13, 5, 1, 1],
    [4, 7, 1, 1],
    [8, 7, 1, 1],
    [9, 8, 1, 1],
    [12, 9, 1, 1],
    [2, 11, 2, 1],
    [6, 12, 1, 1],
    [11, 13, 1, 1],
    [14, 12, 1, 1],
    [5, 14, 1, 1],
    [9, 14, 1, 1],
  ];
  for (const [gx, gy, gw, gh] of bioSpots) {
    const x = gx * cell + 2;
    const y = gy * cell + 2;
    const w = gw * cell - 4;
    const h = gh * cell - 4;
    // Soft cyan halo in albedo
    actx.fillStyle = 'rgba(91, 235, 255, 0.35)';
    actx.fillRect(x - 2, y - 2, w + 4, h + 4);
    actx.fillStyle = SERPENT_FISH_PALETTE.bioCyan;
    actx.fillRect(x, y, w, h);
    actx.fillStyle = '#C8FAFF';
    actx.fillRect(x + 2, y + 2, Math.max(4, w - 4), Math.max(4, h - 4));

    // Emissive map mask so cyan nodes genuinely glow!
    ectx.fillStyle = '#29A8C0';
    ectx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ectx.fillStyle = SERPENT_FISH_PALETTE.bioCyan;
    ectx.fillRect(x, y, w, h);
  }

  // 2. Webbed Bioluminescent Cyan-Teal Fin Membrane Texture (gradient from deep teal base to luminous cyan edge + blocky spots)
  const finCanvas = document.createElement('canvas');
  finCanvas.width = 256;
  finCanvas.height = 256;
  const fctx = finCanvas.getContext('2d')!;

  const finEmCanvas = document.createElement('canvas');
  finEmCanvas.width = 256;
  finEmCanvas.height = 256;
  const fectx = finEmCanvas.getContext('2d')!;

  const finGrad = fctx.createLinearGradient(0, 256, 0, 0);
  finGrad.addColorStop(0, '#1F4957');
  finGrad.addColorStop(0.35, '#2E7E91');
  finGrad.addColorStop(0.75, '#43C8DE');
  finGrad.addColorStop(1, '#79F2FF');
  fctx.fillStyle = finGrad;
  fctx.fillRect(0, 0, 256, 256);

  const finEmGrad = fectx.createLinearGradient(0, 256, 0, 0);
  finEmGrad.addColorStop(0, '#071B21');
  finEmGrad.addColorStop(0.45, '#196C7E');
  finEmGrad.addColorStop(1, '#58E8FF');
  fectx.fillStyle = finEmGrad;
  fectx.fillRect(0, 0, 256, 256);

  // Subtle ribbed fin striations + blocky glowing cyan pixel flecks
  fctx.strokeStyle = 'rgba(15, 36, 46, 0.28)';
  fctx.lineWidth = 3;
  for (let sx = 16; sx < 256; sx += 32) {
    fctx.beginPath();
    fctx.moveTo(sx, 0);
    fctx.lineTo(sx, 256);
    fctx.stroke();
  }
  const finRand = makeSeededRandom(314159);
  for (let i = 0; i < 24; i++) {
    const px = Math.floor(finRand() * 14) * 16 + 16;
    const py = Math.floor(finRand() * 11) * 16 + 16;
    fctx.fillStyle = '#B8FAFF';
    fctx.fillRect(px, py, 10, 10);
    fectx.fillStyle = '#9BF6FF';
    fectx.fillRect(px, py, 10, 10);
  }

  // 3. Pale Steel-Silver Segmented Ventral Plastron Plate Texture
  const bellyCanvas = document.createElement('canvas');
  bellyCanvas.width = 256;
  bellyCanvas.height = 256;
  const bctx = bellyCanvas.getContext('2d')!;
  bctx.fillStyle = SERPENT_FISH_PALETTE.paleBelly;
  bctx.fillRect(0, 0, 256, 256);

  // Articulated transverse belly scute grooves & center keel seam (matching Bottom View!)
  for (let row = 0; row < 4; row++) {
    const y = row * 64;
    bctx.fillStyle = row % 2 === 0 ? '#C5D1D8' : '#B7C4CC';
    bctx.fillRect(0, y, 256, 64);
    bctx.fillStyle = '#82939E';
    bctx.fillRect(0, y + 60, 256, 4);
    bctx.fillStyle = '#DDE6EB';
    bctx.fillRect(0, y + 2, 256, 4);
  }
  // Center vertical armor panel seam
  bctx.fillStyle = 'rgba(72, 88, 100, 0.45)';
  bctx.fillRect(126, 0, 4, 256);

  const makeTex = (canvas: HTMLCanvasElement, repeat = 1): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.anisotropy = aniso;
    tex.needsUpdate = true;
    return tex;
  };

  const dorsalArmor = makeTex(armorCanvas, 1);
  const dorsalEmissive = makeTex(emCanvas, 1);
  const finMembrane = makeTex(finCanvas, 1);
  const finEmissive = makeTex(finEmCanvas, 1);
  const ventralPlate = makeTex(bellyCanvas, 1);

  return {
    dorsalArmor,
    dorsalEmissive,
    finMembrane,
    finEmissive,
    ventralPlate,
    dispose: () => {
      dorsalArmor.dispose();
      dorsalEmissive.dispose();
      finMembrane.dispose();
      finEmissive.dispose();
      ventralPlate.dispose();
    },
  };
}
