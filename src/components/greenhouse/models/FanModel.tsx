import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { makeEmissiveMaterial, makeMetalMaterial, makePlasticMaterial } from '../materials';
import type { DeviceVisualProps } from './DeviceModel';

const frameMat = makeMetalMaterial({ color: '#9fb2c6', roughness: 0.5, metalness: 0.95 });
const motorMat = makePlasticMaterial({ color: '#14243b', roughness: 0.68 });

export function FanModel({ enabled, online, activityLevel, gear }: DeviceVisualProps) {
  const bladeRef = useRef<THREE.Group>(null);
  const led = online ? (enabled ? '#73dfc6' : '#ffb25c') : '#3e5269';
  const ledMat = makeEmissiveMaterial({ color: led, intensity: enabled ? 1.2 : 0.5 });

  const bladeMat = new THREE.MeshStandardMaterial({
    color: '#1a2a40',
    roughness: 0.6,
    metalness: 0.12
  });

  useFrame((_, delta) => {
    if (!bladeRef.current || !online) return;
    bladeRef.current.rotation.z += delta * (enabled ? 14 + activityLevel * 26 : 1.4);
  });

  return (
    <group rotation={[0, Math.PI, 0]}>
      <RoundedBox args={[0.84, 0.84, 0.14]} radius={0.08} smoothness={10} castShadow receiveShadow>
        <primitive object={frameMat} attach="material" />
      </RoundedBox>

      <mesh position={[0, 0, 0.04]} castShadow>
        <cylinderGeometry args={[0.36, 0.36, 0.08, 40]} />
        <meshStandardMaterial color="#0f1b2c" roughness={0.85} metalness={0.1} />
      </mesh>

      <mesh position={[0, 0, 0.08]} castShadow>
        <cylinderGeometry args={[0.12, 0.12, 0.16, 28]} />
        <primitive object={motorMat} attach="material" />
      </mesh>

      <group ref={bladeRef}>
        {Array.from({ length: 5 }, (_, i) => {
          const angle = (i / 5) * Math.PI * 2;
          return (
            <mesh key={i} rotation={[0, 0, angle]} position={[0, 0, 0.09]} castShadow>
              <boxGeometry args={[0.44, 0.08, 0.02]} />
              <primitive object={bladeMat} attach="material" />
            </mesh>
          );
        })}
      </group>

      <mesh position={[0, 0, 0.11]} castShadow>
        <torusGeometry args={[0.36, 0.012, 10, 84]} />
        <primitive object={frameMat} attach="material" />
      </mesh>
      {Array.from({ length: 16 }, (_, i) => {
        const angle = (i / 16) * Math.PI * 2;
        return (
          <mesh key={i} rotation={[0, 0, angle]} position={[0, 0, 0.115]} castShadow>
            <boxGeometry args={[0.74, 0.012, 0.008]} />
            <primitive object={frameMat} attach="material" />
          </mesh>
        );
      })}

      <mesh position={[0.26, 0.26, 0.1]} castShadow>
        <sphereGeometry args={[0.04, 16, 16]} />
        <primitive object={ledMat} attach="material" />
      </mesh>
      {enabled && online ? (
        <mesh position={[0, 0, 0.16]}>
          <ringGeometry args={[0.42 + gear * 0.04, 0.44 + gear * 0.04, 48]} />
          <meshBasicMaterial color="#73dfc6" transparent opacity={0.18 + activityLevel * 0.18} depthWrite={false} />
        </mesh>
      ) : null}

      <mesh position={[0, -0.5, -0.06]} castShadow>
        <boxGeometry args={[0.16, 0.52, 0.12]} />
        <primitive object={frameMat} attach="material" />
      </mesh>
      <mesh position={[0, -0.76, -0.22]} castShadow>
        <boxGeometry args={[0.46, 0.16, 0.26]} />
        <primitive object={frameMat} attach="material" />
      </mesh>
    </group>
  );
}
