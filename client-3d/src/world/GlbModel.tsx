import { memo, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';

const IS_MOBILE_GPU =
  typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const NO_CAST_SHADOW_MODELS = new Set(['plant', 'beanbag', 'co_study_chair', 'rest_lounger']);

interface GlbModelProps {
  name: string;
  position: [number, number, number];
  rotationY?: number;
  scale?: number;
}

export const GlbModel = memo(function GlbModel({
  name,
  position,
  rotationY = 0,
  scale = 1,
}: GlbModelProps) {
  const { scene } = useGLTF(`/models/${name}.glb`);
  const shouldCastShadow = !NO_CAST_SHADOW_MODELS.has(name) && (!IS_MOBILE_GPU || name === 'bookshelf' || name === 'conference_table');

  const cloned = useMemo(() => {
    const copy = scene.clone(true);
    copy.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = shouldCastShadow;
        mesh.receiveShadow = true;
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (mat && mat.transparent) {
          mat.depthWrite = false;
          mat.side = THREE.DoubleSide;
        }
      }
    });
    return copy;
  }, [scene, shouldCastShadow]);

  return (
    <primitive
      object={cloned}
      position={position}
      rotation={[0, rotationY, 0]}
      scale={scale}
    />
  );
});
