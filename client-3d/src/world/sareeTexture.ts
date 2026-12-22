import * as THREE from 'three';
import { SareeDesign } from './types';

interface SareeAssets {
  mask: Uint8ClampedArray;
  solid: Uint8ClampedArray;
  brocadeBase: Uint8ClampedArray;
  brocadeZari: HTMLImageElement;
  kanjivaramZari: HTMLImageElement;
  buttaZari: HTMLImageElement;
}

const SIZE = 512;
let assetsPromise: Promise<SareeAssets | null> | null = null;
const texCache = new Map<string, THREE.CanvasTexture>();

function loadImg(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

function imgToPixels(img: HTMLImageElement): Uint8ClampedArray {
  const c = document.createElement('canvas');
  c.width = SIZE;
  c.height = SIZE;
  const ctx = c.getContext('2d');
  if (!ctx) return new Uint8ClampedArray(SIZE * SIZE * 4);
  ctx.drawImage(img, 0, 0, SIZE, SIZE);
  return ctx.getImageData(0, 0, SIZE, SIZE).data;
}

export function loadSareeAssets(): Promise<SareeAssets | null> {
  if (assetsPromise) return assetsPromise;
  assetsPromise = Promise.all([
    loadImg('/textures/saree/mask.png'),
    loadImg('/textures/saree/solid.png'),
    loadImg('/textures/saree/brocade_base.png'),
    loadImg('/textures/saree/brocade_zari.png'),
    loadImg('/textures/saree/kanjivaram_zari.png'),
    loadImg('/textures/saree/butta_zari.png'),
  ])
    .then(([maskImg, solidImg, brocadeBaseImg, brocadeZari, kanjivaramZari, buttaZari]) => ({
      mask: imgToPixels(maskImg),
      solid: imgToPixels(solidImg),
      brocadeBase: imgToPixels(brocadeBaseImg),
      brocadeZari,
      kanjivaramZari,
      buttaZari,
    }))
    .catch(() => null);
  return assetsPromise;
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  if (h.length !== 6) return [230, 163, 152];
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

export async function getSareeTexture(
  design: SareeDesign,
  sareeHex: string,
  blouseHex: string,
  flipY = false
): Promise<THREE.CanvasTexture | null> {
  const key = `${design}|${sareeHex.toLowerCase()}|${blouseHex.toLowerCase()}|${flipY ? 1 : 0}`;
  const cached = texCache.get(key);
  if (cached) return cached;

  const assets = await loadSareeAssets();
  if (!assets) return null;

  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const imgData = ctx.createImageData(SIZE, SIZE);
  const out = imgData.data;
  const [sr, sg, sb] = hexToRgb(sareeHex);
  const [br, bg, bb] = hexToRgb(blouseHex);
  const basePx = design === 'brocade' ? assets.brocadeBase : assets.solid;
  const maskPx = assets.mask;

  // Darker rich tone for ombre lower drape
  const or2 = Math.round(sr * 0.42);
  const og2 = Math.round(sg * 0.30);
  const ob2 = Math.round(Math.min(255, sb * 0.50 + 28));

  for (let y = 0; y < SIZE; y++) {
    const tOmbre = design === 'ombre' ? Math.max(0, Math.min(1, (y - 250) / 250)) : 0;
    const dr = sr * (1 - tOmbre) + or2 * tOmbre;
    const dg = sg * (1 - tOmbre) + og2 * tOmbre;
    const db = sb * (1 - tOmbre) + ob2 * tOmbre;

    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4;
      const m = maskPx[i] / 255;
      const shade = basePx[i] / 255;
      const bShade = 0.90 + (assets.solid[i] / 255) * 0.14;

      const sR = Math.min(255, dr * shade);
      const sG = Math.min(255, dg * shade);
      const sB = Math.min(255, db * shade);

      const blR = Math.min(255, br * bShade);
      const blG = Math.min(255, bg * bShade);
      const blB = Math.min(255, bb * bShade);

      out[i] = Math.round(blR * (1 - m) + sR * m);
      out[i + 1] = Math.round(blG * (1 - m) + sG * m);
      out[i + 2] = Math.round(blB * (1 - m) + sB * m);
      out[i + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);

  // Overlay authentic zari gold motifs ONLY inside saree mask!
  const overlayImg =
    design === 'brocade'
      ? assets.brocadeZari
      : design === 'zari_border'
        ? assets.kanjivaramZari
        : design === 'butta'
          ? assets.buttaZari
          : null;

  if (overlayImg) {
    // Mask-clipped overlay so zari NEVER spills onto the blouse!
    const ov = document.createElement('canvas');
    ov.width = SIZE;
    ov.height = SIZE;
    const octx = ov.getContext('2d');
    if (octx) {
      octx.drawImage(overlayImg, 0, 0, SIZE, SIZE);
      const ovData = octx.getImageData(0, 0, SIZE, SIZE);
      const opx = ovData.data;
      for (let i = 0; i < opx.length; i += 4) {
        opx[i + 3] = Math.round((opx[i + 3] * maskPx[i]) / 255);
      }
      octx.putImageData(ovData, 0, 0);
      ctx.drawImage(ov, 0, 0);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = flipY;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;

  texCache.set(key, tex);
  return tex;
}
