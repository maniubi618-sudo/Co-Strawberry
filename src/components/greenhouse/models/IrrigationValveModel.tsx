import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { makeEmissiveMaterial, makeMetalMaterial, makePlasticMaterial } from '../materials';
import type { DeviceVisualProps } from './DeviceModel';

const pipeMat = makeMetalMaterial({ color: '#7f93ab', roughness: 0.35, metalness: 0.95 });
const valveMat = makeMetalMaterial({ color: '#b0c3d8', roughness: 0.45, metalness: 0.95 });
const coilMat = makePlasticMaterial({ color: '#1d2b3f', roughness: 0.7 });

export function IrrigationValveModel({ enabled, online, activityLevel, gear }: DeviceVisualProps) {
  const flowRef = useRef<THREE.Mesh>(null);
  const led = online ? (enabled ? '#73dfc6' : '#ffb25c') : '#3e5269';
  const ledMat = makeEmissiveMaterial({ color: led, intensity: enabled ? 1.25 : 0.5 });

  useFrame(({ clock }) => {
    if (!flowRef.current) return;
    flowRef.current.position.z = Math.sin(clock.elapsedTime * (5 + gear * 1.8)) * (0.12 + activityLevel * 0.18);
    const material = flowRef.current.material;
    if (!Array.isArray(material) && 'opacity' in material) {
      material.opacity = enabled && online ? 0.34 + activityLevel * 0.34 + Math.sin(clock.elapsedTime * 5) * 0.12 : 0;
    }
  });

  return (
    <group rotation={[0, Math.PI / 2, 0]}>
      <mesh castShadow>
        <cylinderGeometry args={[0.09, 0.09, 0.9, 28]} />
        <primitive object={pipeMat} attach="material" />
      </mesh>
      <mesh position={[0, 0, -0.18]} castShadow>
        <torusGeometry args={[0.11, 0.02, 10, 30]} />
        <primitive object={pipeMat} attach="material" />
      </mesh>
      <mesh position={[0, 0, 0.18]} castShadow>
        <torusGeometry args={[0.11, 0.02, 10, 30]} />
        <primitive object={pipeMat} attach="material" />
      </mesh>
      <mesh ref={flowRef} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.055, 0.055, 0.42, 18]} />
        <meshBasicMaterial color="#6fb7bf" transparent opacity={enabled && online ? 0.42 : 0} depthWrite={false} />
      </mesh>

      <mesh position={[0, 0.06, 0]} castShadow>
        <sphereGeometry args={[0.16, 24, 24]} />
        <primitive object={valveMat} attach="material" />
      </mesh>
      <mesh position={[0, -0.06, 0]} castShadow>
        <cylinderGeometry args={[0.16, 0.16, 0.14, 24]} />
        <primitive object={valveMat} attach="material" />
      </mesh>

      <RoundedBox args={[0.28, 0.26, 0.22]} radius={0.05} smoothness={8} position={[0, 0.26, 0]} castShadow>
        <primitive object={coilMat} attach="material" />
      </RoundedBox>
      <mesh position={[0.1, 0.35, 0.12]} castShadow>
        <sphereGeometry args={[0.035, 16, 16]} />
        <primitive object={ledMat} attach="material" />
      </mesh>

      <mesh position={[0.18, 0.26, 0]} castShadow>
        <boxGeometry args={[0.06, 0.14, 0.16]} />
        <meshStandardMaterial color="#0f1b2c" roughness={0.6} metalness={0.1} />
      </mesh>

      <mesh position={[0, 0.06, 0.18]} castShadow>
        <cylinderGeometry args={[0.03, 0.03, 0.32, 16]} />
        <meshStandardMaterial color={new THREE.Color('#2a3952')} roughness={0.5} metalness={0.25} />
      </mesh>
      <mesh position={[0, 0.22, 0.32]} castShadow>
        <boxGeometry args={[0.22, 0.03, 0.09]} />
        <meshStandardMaterial color={new THREE.Color('#2a3952')} roughness={0.5} metalness={0.25} />
      </mesh>
    </group>
  );
}
