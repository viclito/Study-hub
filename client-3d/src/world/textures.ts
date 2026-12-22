import * as THREE from 'three';

function makeCanvas(w = 512, h = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  srgb = true,
) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return tex;
}

export function createOakPlankTexture(repeatX: number, repeatY: number) {
  const { canvas, ctx } = makeCanvas(512, 512);
  const plankH = 64;
  for (let y = 0; y < 512; y += plankH) {
    const shade = (Math.sin(y * 0.17) * 8) | 0;
    ctx.fillStyle = `rgb(${210 + shade}, ${166 + shade}, ${114 + shade})`;
    ctx.fillRect(0, y, 512, plankH);

    // Subtle wood grain lines
    ctx.strokeStyle = 'rgba(130, 88, 46, 0.16)';
    ctx.lineWidth = 1.4;
    for (let g = 0; g < 6; g++) {
      ctx.beginPath();
      const gy = y + 8 + g * 9;
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(170, gy + 3, 340, gy - 3, 512, gy);
      ctx.stroke();
    }

    // Plank seam
    ctx.fillStyle = 'rgba(110, 74, 38, 0.35)';
    ctx.fillRect(0, y, 512, 2);
    const sx = ((y * 5) % 420) + 40;
    ctx.fillRect(sx, y, 2, plankH);
  }
  return finalizeTexture(canvas, repeatX, repeatY);
}

export function createHerringboneTexture(repeatX: number, repeatY: number) {
  const { canvas, ctx } = makeCanvas(512, 512);
  const s = 64;
  for (let y = 0; y < 512; y += s) {
    for (let x = 0; x < 512; x += s) {
      const alt = ((x / s + y / s) | 0) % 2 === 0;
      ctx.fillStyle = alt ? '#d9b17f' : '#cca16d';
      ctx.fillRect(x, y, s, s);
      ctx.strokeStyle = 'rgba(116, 80, 42, 0.25)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, s, s);
    }
  }
  return finalizeTexture(canvas, repeatX, repeatY);
}

export function createCarpetTexture(
  baseHex: string,
  dotHex: string,
  repeatX: number,
  repeatY: number,
) {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = dotHex;
  for (let y = 0; y < 256; y += 8) {
    for (let x = ((y / 8) % 2) * 4; x < 256; x += 8) {
      ctx.fillRect(x, y, 3, 3);
    }
  }
  return finalizeTexture(canvas, repeatX, repeatY);
}

export function createStoneTileTexture(
  baseHex: string,
  groutHex: string,
  repeatX: number,
  repeatY: number,
) {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = groutHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, 128, 128);
  ctx.strokeRect(128, 0, 128, 128);
  ctx.strokeRect(0, 128, 128, 128);
  ctx.strokeRect(128, 128, 128, 128);
  return finalizeTexture(canvas, repeatX, repeatY);
}

export function createStripedRugTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  const colors = ['#d98245', '#e4b74f', '#5d8a66', '#4a88a8'];
  const band = 512 / (colors.length * 2);
  for (let i = 0; i < colors.length * 2; i++) {
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(0, i * band, 512, band);
  }
  ctx.strokeStyle = 'rgba(255,248,236,0.45)';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 492);
  return finalizeTexture(canvas, 1, 1);
}
