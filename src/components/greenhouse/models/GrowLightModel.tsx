import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { makeEmissiveMaterial, makeMetalMaterial, makePlasticMaterial } from '../materials';
import type { DeviceVisualProps } from './DeviceModel';

const frameMat = makeMetalMaterial({ color: '#a7bbcf', roughness: 0.42, metalness: 0.95 });
const housingMat = makePlasticMaterial({ color: '#14243b', roughness: 0.7 });
const offDiffuserMat = makePlasticMaterial({ color: '#0b1220', roughness: 0.35 });

export function GrowLightModel({ enabled, online, activityLevel }: DeviceVisualProps) {
  const beamRef = useRef<THREE.Mesh>(null);
  const glowColor = online ? '#d7b96a' : '#3e5269';
  const diffuserMat = enabled ? makeEmissiveMaterial({ color: glowColor, intensity: 1.8 }) : offDiffuserMat;

  useFrame(({ clock }) => {
    if (!beamRef.current) return;
    const material = beamRef.current.material;
    if (!Array.isArray(material) && 'opacity' in material) {
      material.opacity = enabled && online ? 0.12 + activityLevel * 0.18 + Math.sin(clock.elapsedTime * 2.2) * 0.04 : 0;
    }
    beamRef.current.scale.set(enabled && online ? 1 + activityLevel * 0.18 : 1, enabled && online ? 1 + activityLevel * 0.12 : 1, 1);
  });

  return (
    <group rotation={[0, Math.PI / 2, 0]}>
      <RoundedBox args={[1.25, 0.14, 0.26]} radius={0.07} smoothness={10} castShadow receiveShadow>
        <primitive object={housingMat} attach="material" />
      </RoundedBox>
      <RoundedBox args={[1.18, 0.06, 0.2]} radius={0.05} smoothness={10} position={[0, -0.05, 0]} castShadow>
        <primitive object={diffuserMat} attach="material" />
      </RoundedBox>

      <mesh position={[-0.52, 0.12, 0]} castShadow>
        <cylinderGeometry args={[0.02, 0.02, 0.35, 16]} />
        <primitive object={frameMat} attach="material" />
      </mesh>
      <mesh position={[0.52, 0.12, 0]} castShadow>
        <cylinderGeometry args={[0.02, 0.02, 0.35, 16]} />
        <primitive object={frameMat} attach="material" />
      </mesh>
      <mesh position={[-0.52, 0.3, 0]} castShadow>
        <sphereGeometry args={[0.03, 14, 14]} />
        <primitive object={frameMat} attach="material" />
      </mesh>
      <mesh position={[0.52, 0.3, 0]} castShadow>
        <sphereGeometry args={[0.03, 14, 14]} />
        <primitive object={frameMat} attach="material" />
      </mesh>

      <mesh position={[0.62, 0.03, 0.1]} castShadow>
        <boxGeometry args={[0.18, 0.1, 0.14]} />
        <meshStandardMaterial color="#0f1b2c" roughness={0.65} metalness={0.08} />
      </mesh>
      <mesh ref={beamRef} position={[0, -0.82, 0]} visible={online}>
        <boxGeometry args={[1.18, 1.55, 0.22]} />
        <meshBasicMaterial color="#f1d27a" transparent opacity={enabled ? 0.18 : 0} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}
