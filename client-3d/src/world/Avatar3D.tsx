import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { AvatarConfig, DEFAULT_ANARKALI_AVATAR, DEFAULT_AVATAR, DEFAULT_MALE_AVATAR, DEFAULT_SAREE_AVATAR } from './types';
import { getSareeTexture } from './sareeTexture';
import { getAnarkaliTexture } from './anarkaliTexture';

interface Avatar3DProps {
  config?: AvatarConfig;
  moving?: boolean;
  seated?: boolean;
  raisingHand?: boolean;
  holdingCoffee?: boolean;
  holdingBook?: boolean;
  previewSpin?: boolean;
  isRemote?: boolean;
  phaseOffset?: number;
  castShadow?: boolean;
}

const SKIN_MATS = ['Std_Skin_Head', 'Std_Skin_Body', 'Std_Skin_Arm', 'Std_Skin_Leg', 'Mat_Skin', 'AvatarHead', 'AvatarBody'];
const HAIR_MATS = ['Mat_Hair', 'Mat_Hair_Shadow'];
const TOP_MATS = ['Mat_Jacket_Teal', 'Mat_Jacket_Navy'];
const BOTTOM_MATS = ['Mat_Pants_Cargo', 'Mat_Pants_Trim'];
const SHOE_MATS = ['Mat_Shoe_Charcoal', 'Mat_Shoe_Teal', 'Mat_Shoe_Navy'];

const CUSTOMIZABLE_MATS = new Set([
  ...SKIN_MATS,
  ...HAIR_MATS,
  ...TOP_MATS,
  ...BOTTOM_MATS,
  ...SHOE_MATS,
  'Mat_Jacket_Charcoal',
  'Mat_Jacket_Rib',
  'Mat_Saree_Outfit',
  'Mat_Saree_Tassel',
  'Mat_Anarkali_Dress',
]);

// Cache normalized grayscale luminance textures once per original texture UUID so
// any chosen hair/top/skirt/boot/skin hex color tints accurately while preserving
// every hair strand, fabric weave, and pleat shadow!
const GRAYSCALE_TEX_CACHE = new Map<string, THREE.CanvasTexture>();

function getTintableMap(origMap: THREE.Texture | null, boostTarget = 0.86): THREE.Texture | null {
  if (!origMap) return null;
  const cached = GRAYSCALE_TEX_CACHE.get(origMap.uuid);
  if (cached) return cached;

  const img = origMap.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap | undefined;
  if (!img || !('width' in img) || img.width === 0) return origMap;

  const w = Math.min(512, img.width);
  const h = Math.min(512, img.height);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return origMap;

  try {
    ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h);
    const px = data.data;
    // Measure average luminance so dark baked hair/skirt textures normalize cleanly around boostTarget
    let sum = 0;
    let count = 0;
    for (let i = 0; i < px.length; i += 16) {
      sum += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      count += 1;
    }
    const mean = Math.max(25, sum / Math.max(1, count));
    const scale = (boostTarget * 255) / mean;
    for (let i = 0; i < px.length; i += 4) {
      const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      const v = Math.min(255, Math.max(20, Math.round(lum * scale)));
      px[i] = v;
      px[i + 1] = v;
      px[i + 2] = v;
    }
    ctx.putImageData(data, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.flipY = origMap.flipY;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = origMap.wrapS;
    tex.wrapT = origMap.wrapT;
    tex.needsUpdate = true;
    GRAYSCALE_TEX_CACHE.set(origMap.uuid, tex);
    return tex;
  } catch {
    return origMap;
  }
}

// Shared lightweight ground contact-shadow disc for distant remote avatars
const SHARED_SHADOW_GEO = new THREE.CircleGeometry(0.32, 14);
SHARED_SHADOW_GEO.rotateX(-Math.PI / 2);
const SHARED_SHADOW_MAT = new THREE.MeshBasicMaterial({
  color: '#2c302e',
  transparent: true,
  opacity: 0.18,
  depthWrite: false,
});

const DEFAULT_SKIN_RGB = new THREE.Color(DEFAULT_AVATAR.skinTone);

export function Avatar3D({
  config = DEFAULT_AVATAR,
  moving = false,
  seated = false,
  previewSpin = false,
  isRemote = false,
  phaseOffset = 0,
  castShadow = true,
}: Avatar3DProps) {
  const rootRef = useRef<THREE.Group>(null);
  const accumDt = useRef(0);
  const frameTick = useRef(0);
  const worldPos = useRef(new THREE.Vector3());
  const { camera } = useThree();
  const isMale = config.gender === 'male';
  const isAnarkali = config.gender === 'anarkali';
  const isSaree = !isMale && !isAnarkali;
  // Remote crowd bots ALWAYS use the ultra-light 559 KB crowd mesh (14k tris, zero heavy textures)
  // so 50/50 lobbies run butter-smooth with zero lag!
  const modelUrl = isRemote
    ? '/models/crowd_bot.glb'
    : isMale
      ? '/models/male_avatar.glb'
      : isAnarkali
        ? '/models/anarkali_avatar.glb'
        : '/models/female_saree_avatar.glb';
  const genderDefaults = isMale
    ? DEFAULT_MALE_AVATAR
    : isAnarkali
      ? DEFAULT_ANARKALI_AVATAR
      : DEFAULT_SAREE_AVATAR;
  const { scene, animations } = useGLTF(modelUrl);

  const { cloneRoot, materials, origMaps, mixer, actions } = useMemo(() => {
    const copy = skeletonClone(scene);
    const matMap = new Map<string, THREE.MeshStandardMaterial>();
    const mapOrigins = new Map<string, THREE.Texture | null>();

    copy.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = castShadow;
        mesh.receiveShadow = !isRemote;
        mesh.frustumCulled = false;

        if (mesh.material && !Array.isArray(mesh.material)) {
          const orig = mesh.material as THREE.MeshStandardMaterial;
          if (CUSTOMIZABLE_MATS.has(orig.name)) {
            let cloned = matMap.get(orig.name);
            if (!cloned) {
              cloned = orig.clone();
              mapOrigins.set(orig.name, orig.map ?? null);
              matMap.set(orig.name, cloned);
            }
            mesh.material = cloned;
          }
        }
      }
    });

    const animMixer = new THREE.AnimationMixer(copy);
    const actMap = new Map<string, THREE.AnimationAction>();
    for (const clip of animations) {
      const action = animMixer.clipAction(clip);
      action.setLoop(THREE.LoopRepeat, Infinity);
      const raw = clip.name.toLowerCase();
      if (raw.startsWith('walk')) actMap.set('Walk', action);
      else if (raw.startsWith('sit')) actMap.set('Sit', action);
      else if (raw.startsWith('idle')) actMap.set('Idle', action);
      else actMap.set(clip.name, action);
    }

    return { cloneRoot: copy, materials: matMap, origMaps: mapOrigins, mixer: animMixer, actions: actMap };
  }, [scene, animations, castShadow, isRemote]);

  const activeNameRef = useRef<string | null>(null);

  useEffect(() => {
    const activeNameReset = () => { activeNameRef.current = null; };
    activeNameReset();
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(cloneRoot);
      materials.forEach((m) => m.dispose());
    };
  }, [mixer, cloneRoot, materials]);

  useEffect(() => {
    const targetName = seated ? 'Sit' : moving ? 'Walk' : 'Idle';
    if (activeNameRef.current === targetName) return;

    const next = actions.get(targetName) ?? actions.get('Idle');
    const prev = activeNameRef.current ? actions.get(activeNameRef.current) : undefined;
    if (!next) return;

    next.reset().setEffectiveWeight(1);
    next.setEffectiveTimeScale(targetName === 'Walk' ? 1.15 : 1.0);
    if (phaseOffset > 0 && next.getClip().duration > 0) {
      next.time = (phaseOffset % 1) * next.getClip().duration;
    }
    if (prev && prev !== next) {
      prev.fadeOut(0.18);
      next.fadeIn(0.18).play();
    } else {
      next.play();
    }
    activeNameRef.current = targetName;
  }, [moving, seated, actions, phaseOffset]);

  useEffect(() => {
    const applyTintable = (names: string[], hex: string, defaultHex: string, keepDefaultColorFactor = false) => {
      const isDefault = hex.toLowerCase() === defaultHex.toLowerCase();
      for (const name of names) {
        const m = materials.get(name);
        if (!m) continue;
        const origMap = origMaps.get(name) ?? null;
        if (origMap) {
          if (isDefault && !keepDefaultColorFactor) {
            m.map = origMap;
            m.color.set('#ffffff');
          } else if (isDefault && keepDefaultColorFactor) {
            // Preserve baked luminance-normalized maps multiplied by exact turnaround color!
            m.map = origMap;
            m.color.set(defaultHex);
          } else {
            // Normalized grayscale map preserves strands/weaves while rendering exact chosen color!
            m.map = getTintableMap(origMap, 0.88);
            m.color.set(hex);
          }
        } else {
          m.color.set(hex);
        }
        m.needsUpdate = true;
      }
    };

    // Skin: keep painted facial makeup/blush intact, tint relative to default peach tone
    const baseSkinColor = new THREE.Color(genderDefaults.skinTone);
    const skinHex = config.skinTone || genderDefaults.skinTone;
    const isDefaultSkin = skinHex.toLowerCase() === genderDefaults.skinTone.toLowerCase();
    const targetSkin = new THREE.Color(skinHex);
    const relR = Math.min(1.25, targetSkin.r / Math.max(0.05, baseSkinColor.r));
    const relG = Math.min(1.25, targetSkin.g / Math.max(0.05, baseSkinColor.g));
    const relB = Math.min(1.25, targetSkin.b / Math.max(0.05, baseSkinColor.b));
    for (const sname of SKIN_MATS) {
      const m = materials.get(sname);
      if (!m) continue;
      if (isDefaultSkin) {
        m.color.set('#ffffff');
      } else {
        m.color.setRGB(relR, relG, relB);
      }
      m.needsUpdate = true;
    }

    // For remote crowd bots, keep lightweight tinting without expensive per-bot CanvasTexture work
    if (isRemote) {
      for (const name of TOP_MATS) {
        const m = materials.get(name);
        if (m) m.color.set(config.outfitColor || DEFAULT_AVATAR.outfitColor);
      }
      for (const name of HAIR_MATS) {
        const m = materials.get(name);
        if (m) m.color.set(config.hairColor || DEFAULT_AVATAR.hairColor);
      }
      for (const name of BOTTOM_MATS) {
        const m = materials.get(name);
        if (m) m.color.set(config.pantsColor || DEFAULT_AVATAR.pantsColor);
      }
      return;
    }

    // For male_avatar.glb, Blender exported grayscale normalized maps for Hair, Jacket, and Pants,
    // so multiply by exact turnaround hex even at default!
    applyTintable(HAIR_MATS, config.hairColor || genderDefaults.hairColor, genderDefaults.hairColor, isMale);
    applyTintable(TOP_MATS, config.outfitColor || genderDefaults.outfitColor, genderDefaults.outfitColor, isMale);
    applyTintable(BOTTOM_MATS, config.pantsColor || genderDefaults.pantsColor, genderDefaults.pantsColor, isMale);
    applyTintable(SHOE_MATS, config.shoeAccentColor || genderDefaults.shoeAccentColor, genderDefaults.shoeAccentColor, false);

    // Anarkali live gown color + 5 couture pattern designs (keeps gold cuffs & dupatta untouched!)
    if (isAnarkali) {
      const dm = materials.get('Mat_Anarkali_Dress');
      if (dm) {
        const dc = config.outfitColor || DEFAULT_ANARKALI_AVATAR.outfitColor;
        const design = config.anarkaliDesign ?? 'solid';
        const flipY = origMaps.get('Mat_Anarkali_Dress')?.flipY ?? false;
        dm.map = getAnarkaliTexture(design, dc, flipY);
        dm.color.set('#ffffff');
        dm.needsUpdate = true;
      }
    }

    // Saree dynamic compositor: recolors saree body + design zari pattern + blouse independently!
    let cancelled = false;
    if (isSaree) {
      const sareeMat = materials.get('Mat_Saree_Outfit');
      const tasselMat = materials.get('Mat_Saree_Tassel');
      const sareeColor = config.outfitColor || DEFAULT_SAREE_AVATAR.outfitColor;
      const blouseColor = config.jacketLowerColor || DEFAULT_SAREE_AVATAR.jacketLowerColor;
      const design = config.sareeDesign ?? 'solid';
      if (tasselMat) {
        tasselMat.color.set(sareeColor);
        tasselMat.needsUpdate = true;
      }
      if (sareeMat) {
        const flipY = origMaps.get('Mat_Saree_Outfit')?.flipY ?? false;
        void getSareeTexture(design, sareeColor, blouseColor, flipY).then((tex) => {
          if (cancelled || !tex) return;
          sareeMat.map = tex;
          sareeMat.color.set('#ffffff');
          sareeMat.needsUpdate = true;
        });
      }
    }
    return () => {
      cancelled = true;
    };
  }, [materials, origMaps, config, genderDefaults, isMale, isSaree, isAnarkali, isRemote]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);

    if (isRemote && rootRef.current) {
      frameTick.current += 1;
      // Seated remote crowd bots barely move — throttle drastically for smooth 60 FPS!
      if (seated && frameTick.current > 2 && frameTick.current % 12 !== 0) {
        accumDt.current += dt;
        return;
      }
      rootRef.current.getWorldPosition(worldPos.current);
      const dist = camera.position.distanceTo(worldPos.current);
      const stride = dist > 30 ? 8 : dist > 18 ? 4 : dist > 10 ? 2 : 1;
      accumDt.current += dt;
      if (frameTick.current % stride === 0) {
        mixer.update(accumDt.current);
        accumDt.current = 0;
      }
    } else {
      mixer.update(dt);
    }

    if (previewSpin && rootRef.current) {
      rootRef.current.rotation.y += dt * 0.45;
    }
  });

  return (
    <group ref={rootRef}>
      <primitive object={cloneRoot} />
      {isRemote && !castShadow && (
        <mesh
          geometry={SHARED_SHADOW_GEO}
          material={SHARED_SHADOW_MAT}
          position={[0, 0.015, 0]}
        />
      )}
    </group>
  );
}

// Lazy-load heavy hero models on demand so initial startup downloads only the active model!
useGLTF.preload('/models/crowd_bot.glb');
