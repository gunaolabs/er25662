import * as THREE from 'three';

export interface MercusuarTextureBank {
  redBrick: THREE.CanvasTexture;
  whiteBrick: THREE.CanvasTexture;
  ashlarStone: THREE.CanvasTexture;
  cliffRock: THREE.CanvasTexture;
  timberPlank: THREE.CanvasTexture;
  shingleRoof: THREE.CanvasTexture;
  consoleFace: THREE.CanvasTexture;
  coastalWater: THREE.CanvasTexture;
  dispose: () => void;
}

function configureTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(Math.max(maxAnisotropy, 1), 8);
  tex.needsUpdate = true;
  return tex;
}

function createBrickTexture(
  baseColors: string[],
  mortarColor: string,
  highlightColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = mortarColor;
  ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 4;
  const rowH = size / rows;
  const colW = size / cols;
  const gap = 3;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const idx = Math.abs(r * 7 + c * 13) % baseColors.length;
      const x = c * colW + offset;
      const y = r * rowH;

      ctx.fillStyle = baseColors[idx];
      ctx.fillRect(x + gap * 0.5, y + gap * 0.5, colW - gap, rowH - gap);

      // Subtle top bevel highlight & bottom lip shade for crisp blocky masonry look
      ctx.fillStyle = highlightColor;
      ctx.fillRect(x + gap * 0.5, y + gap * 0.5, colW - gap, 2.5);
      ctx.fillStyle = 'rgba(20, 14, 12, 0.14)';
      ctx.fillRect(x + gap * 0.5, y + rowH - gap * 0.5 - 2.5, colW - gap, 2.5);
    }
  }

  return configureTexture(canvas, maxAnisotropy, 1, 1);
}

function createAshlarStoneTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#5F666D';
  ctx.fillRect(0, 0, size, size);

  const tones = ['#8D9398', '#969CA1', '#82898F', '#9BA0A4', '#7C8389'];
  const rows = 6;
  const rowH = size / rows;
  const gap = 4;

  for (let r = 0; r < rows; r++) {
    const widths = r % 2 === 0 ? [84, 92, 80] : [64, 104, 88];
    let x = 0;
    for (let i = 0; i < widths.length; i++) {
      const w = widths[i];
      const tone = tones[(r * 5 + i * 3) % tones.length];
      ctx.fillStyle = tone;
      ctx.fillRect(x + gap * 0.5, r * rowH + gap * 0.5, w - gap, rowH - gap);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fillRect(x + gap * 0.5, r * rowH + gap * 0.5, w - gap, 3);
      ctx.fillStyle = 'rgba(24, 30, 36, 0.18)';
      ctx.fillRect(x + gap * 0.5, (r + 1) * rowH - gap * 0.5 - 3, w - gap, 3);
      x += w;
    }
  }

  return configureTexture(canvas, maxAnisotropy, 1, 1);
}

function createCliffRockTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#5D666D';
  ctx.fillRect(0, 0, size, size);

  const bands = ['#535C63', '#667077', '#4D555C', '#6D767D', '#586168'];
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = bands[i % bands.length];
    const y = (i / 18) * size;
    const h = 16 + ((i * 11) % 14);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size * 0.35, y + ((i % 2 === 0 ? 1 : -1) * 5));
    ctx.lineTo(size * 0.72, y + ((i % 3 === 0 ? -4 : 4)));
    ctx.lineTo(size, y);
    ctx.lineTo(size, y + h);
    ctx.lineTo(0, y + h);
    ctx.closePath();
    ctx.fill();
  }

  // Craggy fissure lines
  ctx.strokeStyle = 'rgba(30, 36, 42, 0.32)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const sx = (i * 53) % size;
    const sy = (i * 37) % size;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 18, sy + 24);
    ctx.lineTo(sx + 8, sy + 48);
    ctx.stroke();
  }

  return configureTexture(canvas, maxAnisotropy, 1, 1);
}

function createTimberPlankTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#6E4728';
  ctx.fillRect(0, 0, size, size);

  const planks = 6;
  const plankH = size / planks;
  const woodTones = ['#9B6A3F', '#A37246', '#8F5F37', '#9F6D42', '#95643B', '#A8774B'];

  for (let p = 0; p < planks; p++) {
    const y = p * plankH;
    ctx.fillStyle = woodTones[p % woodTones.length];
    ctx.fillRect(0, y + 2, size, plankH - 4);

    // Subtle grain streaks
    ctx.fillStyle = 'rgba(65, 38, 18, 0.14)';
    for (let g = 0; g < 4; g++) {
      const gy = y + 6 + g * 8;
      ctx.fillRect(0, gy, size, 1.5);
    }

    // Plank seam highlight
    ctx.fillStyle = 'rgba(255, 232, 200, 0.12)';
    ctx.fillRect(0, y + 2, size, 2);

    // Staggered vertical board joint + iron nail dots
    const jointX = ((p * 89 + 44) % (size - 40)) + 20;
    ctx.fillStyle = '#5A381E';
    ctx.fillRect(jointX, y + 2, 2.5, plankH - 4);

    ctx.fillStyle = '#3B3F44';
    ctx.fillRect(jointX - 7, y + 8, 3, 3);
    ctx.fillRect(jointX - 7, y + plankH - 12, 3, 3);
    ctx.fillRect(jointX + 7, y + 8, 3, 3);
    ctx.fillRect(jointX + 7, y + plankH - 12, 3, 3);
  }

  return configureTexture(canvas, maxAnisotropy, 1, 1);
}

function createShingleRoofTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#5F3420';
  ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 6;
  const rowH = size / rows;
  const colW = size / cols;
  const tones = ['#874D32', '#945538', '#7C452C', '#8E5236'];

  for (let r = 0; r < rows; r++) {
    const shift = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + shift;
      const y = r * rowH;
      ctx.fillStyle = tones[Math.abs(r * 3 + c * 5) % tones.length];
      ctx.fillRect(x + 1.5, y + 1.5, colW - 3, rowH - 3);
      ctx.fillStyle = 'rgba(20, 10, 6, 0.24)';
      ctx.fillRect(x + 1.5, y + rowH - 4.5, colW - 3, 3);
    }
  }

  return configureTexture(canvas, maxAnisotropy, 1, 1);
}

function createConsoleFaceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Painted steel control panel surface
  ctx.fillStyle = '#626C75';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#3E464E';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, w - 6, h - 6);

  // Left pair of brass analog dials
  const dials = [
    { x: 54, y: 54, r: 26, angle: -0.75 },
    { x: 118, y: 54, r: 22, angle: 0.45 },
  ];
  for (const d of dials) {
    ctx.fillStyle = '#C79B44';
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r + 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#F2EFE6';
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#3E464E';
    ctx.lineWidth = 2;
    for (let t = 0; t < 8; t++) {
      const a = (t / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(d.x + Math.cos(a) * (d.r - 6), d.y + Math.sin(a) * (d.r - 6));
      ctx.lineTo(d.x + Math.cos(a) * (d.r - 2), d.y + Math.sin(a) * (d.r - 2));
      ctx.stroke();
    }

    ctx.strokeStyle = '#C44B3A';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x + Math.cos(d.angle) * (d.r - 6), d.y + Math.sin(d.angle) * (d.r - 6));
    ctx.stroke();
  }

  // Right indicator lamps + switch slots
  const lamps = ['#65C466', '#FFB830', '#E05344'];
  for (let i = 0; i < lamps.length; i++) {
    ctx.fillStyle = '#2B3138';
    ctx.fillRect(160 + i * 26, 24, 18, 18);
    ctx.fillStyle = lamps[i];
    ctx.fillRect(163 + i * 26, 27, 12, 12);
  }

  // Lower lever track slots
  ctx.fillStyle = '#262C33';
  ctx.fillRect(160, 62, 74, 38);
  ctx.strokeStyle = '#9BA4AC';
  ctx.lineWidth = 2;
  for (let s = 0; s < 3; s++) {
    ctx.beginPath();
    ctx.moveTo(174 + s * 22, 68);
    ctx.lineTo(174 + s * 22, 94);
    ctx.stroke();
  }

  // Brass nameplate
  ctx.fillStyle = '#C79B44';
  ctx.fillRect(30, 96, 110, 14);
  ctx.fillStyle = '#3B2C12';
  ctx.fillRect(38, 101, 94, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(Math.max(maxAnisotropy, 1), 8);
  tex.needsUpdate = true;
  return tex;
}

function createCoastalWaterTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#5CA6C8';
  ctx.fillRect(0, 0, size, size);

  // Stylized wave stripes matching the sheet's coastal waterbase
  for (let row = 0; row < 8; row++) {
    const y = row * 32 + 12;
    ctx.strokeStyle = row % 2 === 0 ? 'rgba(220, 239, 247, 0.42)' : 'rgba(65, 134, 168, 0.32)';
    ctx.lineWidth = row % 2 === 0 ? 4.5 : 6;
    ctx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const wy = y + Math.sin((x / size) * Math.PI * 4 + row * 1.1) * 5;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }

  // Crisp blocky water highlight dashes
  ctx.fillStyle = 'rgba(235, 248, 255, 0.25)';
  for (let i = 0; i < 18; i++) {
    const rx = (i * 59) % size;
    const ry = (i * 43) % size;
    ctx.fillRect(rx, ry, 24, 3.5);
  }

  return configureTexture(canvas, maxAnisotropy, 2.5, 2.5);
}

export function createMercusuarTextures(maxAnisotropy: number): MercusuarTextureBank {
  const redBrick = createBrickTexture(
    ['#C44B3A', '#BA4434', '#CE5342', '#B23F30', '#C84E3D'],
    '#8A3226',
    'rgba(255, 215, 195, 0.14)',
    maxAnisotropy
  );
  const whiteBrick = createBrickTexture(
    ['#DDD6C7', '#E3DDD0', '#D4CCB9', '#DCD5C6', '#CFC6B2'],
    '#ABA190',
    'rgba(255, 255, 255, 0.28)',
    maxAnisotropy
  );
  const ashlarStone = createAshlarStoneTexture(maxAnisotropy);
  const cliffRock = createCliffRockTexture(maxAnisotropy);
  const timberPlank = createTimberPlankTexture(maxAnisotropy);
  const shingleRoof = createShingleRoofTexture(maxAnisotropy);
  const consoleFace = createConsoleFaceTexture(maxAnisotropy);
  const coastalWater = createCoastalWaterTexture(maxAnisotropy);

  return {
    redBrick,
    whiteBrick,
    ashlarStone,
    cliffRock,
    timberPlank,
    shingleRoof,
    consoleFace,
    coastalWater,
    dispose: () => {
      redBrick.dispose();
      whiteBrick.dispose();
      ashlarStone.dispose();
      cliffRock.dispose();
      timberPlank.dispose();
      shingleRoof.dispose();
      consoleFace.dispose();
      coastalWater.dispose();
    },
  };
}
