import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';

interface GlbModelProps {
  name: string;
  position: [number, number, number];
  rotationY?: number;
  scale?: number;
}

export function GlbModel({
  name,
  position,
  rotationY = 0,
  scale = 1,
}: GlbModelProps) {
  const { scene } = useGLTF(`/models/${name}.glb`);

  const cloned = useMemo(() => {
    const copy = scene.clone(true);
    copy.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (mat && mat.transparent) {
          mat.depthWrite = false;
          mat.side = THREE.DoubleSide;
        }
      }
    });
    return copy;
  }, [scene]);

  return (
    <primitive
      object={cloned}
      position={position}
      rotation={[0, rotationY, 0]}
      scale={scale}
    />
  );
}
