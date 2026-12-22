import * as THREE from 'three';
import { AnarkaliDesign } from './types';

const SIZE = 512;
const cache = new Map<string, THREE.CanvasTexture>();

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  if (h.length !== 6) return [30, 30, 32];
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

/**
 * Generates a crisp, cached 512x512 Anarkali gown CanvasTexture matching
 * our dress UV layout (U wraps around the 360° flared skirt/bodice, V runs
 * top neckline=0 -> waist~0.3 -> floor hem=1 with flipY=false).
 */
export function getAnarkaliTexture(
  design: AnarkaliDesign,
  baseHex: string,
  flipY = false
): THREE.CanvasTexture {
  const key = `${design}|${baseHex.toLowerCase()}|${flipY ? 1 : 0}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;

  const [r, g, b] = hexToRgb(baseHex);
  const darkHex = `rgb(${Math.round(r * 0.42)}, ${Math.round(g * 0.34)}, ${Math.round(b * 0.48)})`;
  const lightHex = `rgb(${Math.min(255, Math.round(r * 1.18 + 10))}, ${Math.min(255, Math.round(g * 1.18 + 10))}, ${Math.min(255, Math.round(b * 1.18 + 10))})`;

  // Base silk fill (or luminous ombré gradient)
  if (design === 'ombre') {
    const grad = ctx.createLinearGradient(0, 0, 0, SIZE);
    grad.addColorStop(0.0, lightHex);
    grad.addColorStop(0.36, baseHex);
    grad.addColorStop(1.0, darkHex);
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = baseHex;
  }
  ctx.fillRect(0, 0, SIZE, SIZE);

  // Subtle vertical pleated sheen (enhances the 16 sculpted kalis realistically!)
  for (let i = 0; i < 16; i++) {
    const x0 = (i / 16) * SIZE;
    const w = SIZE / 16;
    const pg = ctx.createLinearGradient(x0, 0, x0 + w, 0);
    pg.addColorStop(0.0, 'rgba(0,0,0,0.14)');
    pg.addColorStop(0.5, 'rgba(255,255,255,0.06)');
    pg.addColorStop(1.0, 'rgba(0,0,0,0.14)');
    ctx.fillStyle = pg;
    ctx.fillRect(x0, 0, w, SIZE);
  }

  // Soft gold zari helpers
  const goldHi = '#E5C675';
  const goldMd = '#BFA054';
  const goldLt = '#F4DF9E';

  if (design === 'zari_border' || design === 'ombre') {
    // Rich wide antique-gold hem border at bottom of flared skirt (V near 1.0 -> y near 512!)
    const yStart = design === 'ombre' ? 472 : 446;
    ctx.fillStyle = goldMd;
    ctx.fillRect(0, yStart, SIZE, SIZE - yStart);
    ctx.fillStyle = goldHi;
    ctx.fillRect(0, yStart + 6, SIZE, 6);
    ctx.fillRect(0, SIZE - 14, SIZE, 6);
    ctx.fillStyle = 'rgba(20,16,12,0.45)';
    ctx.fillRect(0, yStart + 18, SIZE, SIZE - yStart - 36);
    // Temple diamond motifs around entire 360° hem
    const step = 24;
    for (let x = 0; x < SIZE; x += step) {
      const cx = x + step / 2;
      const cy = (yStart + SIZE) / 2;
      ctx.fillStyle = goldLt;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 10);
      ctx.lineTo(cx + 7, cy);
      ctx.lineTo(cx, cy + 10);
      ctx.lineTo(cx - 7, cy);
      ctx.closePath();
      ctx.fill();
      // Small upper lotus dot
      ctx.fillStyle = goldHi;
      ctx.beginPath();
      ctx.arc(cx, yStart - 8, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Delicate waist belt trim (~V = 0.30 -> y = 154)
    ctx.fillStyle = goldHi;
    ctx.fillRect(0, 152, SIZE, 5);
    ctx.fillStyle = goldLt;
    ctx.fillRect(0, 159, SIZE, 2);
  }

  if (design === 'butta') {
    // Scattered gold floral butta motifs across bodice & flared skirt
    for (let row = 0; row < 10; row++) {
      const y = 34 + row * 45;
      const off = row % 2 === 1 ? 24 : 0;
      for (let x = 18 + off; x < SIZE; x += 48) {
        ctx.fillStyle = goldHi;
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(x + Math.cos(a) * 5.2, y + Math.sin(a) * 5.2, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = goldLt;
        ctx.beginPath();
        ctx.arc(x, y, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Slim gold hem & waist line
    ctx.fillStyle = goldHi;
    ctx.fillRect(0, 494, SIZE, 10);
    ctx.fillStyle = goldLt;
    ctx.fillRect(0, 488, SIZE, 2.5);
  }

  if (design === 'kali_stripes') {
    // Traditional royal vertical gold kali panel seams from waist straight to hem!
    ctx.fillStyle = goldHi;
    ctx.fillRect(0, 152, SIZE, 7);
    ctx.fillStyle = goldLt;
    ctx.fillRect(0, 162, SIZE, 2);
    for (let i = 0; i < 16; i++) {
      const x = Math.round((i / 16) * SIZE);
      ctx.fillStyle = goldHi;
      ctx.fillRect(x - 1, 156, 3, SIZE - 156);
      // Small diamond beads down every kali seam
      ctx.fillStyle = goldLt;
      for (let y = 184; y < 480; y += 34) {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, y - 4);
        ctx.lineTo(x + 4, y);
        ctx.lineTo(x + 0.5, y + 4);
        ctx.lineTo(x - 3, y);
        ctx.closePath();
        ctx.fill();
      }
    }
    // Matching ornate hem bar
    ctx.fillStyle = goldMd;
    ctx.fillRect(0, 482, SIZE, 30);
    ctx.fillStyle = goldLt;
    ctx.fillRect(0, 486, SIZE, 3);
    ctx.fillRect(0, 502, SIZE, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = flipY;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  cache.set(key, tex);
  return tex;
}
