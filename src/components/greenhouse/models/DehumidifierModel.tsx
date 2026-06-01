import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { makeEmissiveMaterial, makeMetalMaterial, makePlasticMaterial, makeRubberMaterial } from '../materials';
import type { DeviceVisualProps } from './DeviceModel';

const bodyMat = makePlasticMaterial({ color: '#253a55', roughness: 0.72 });
const panelMat = makePlasticMaterial({ color: '#101b2a', roughness: 0.55 });
const metalMat = makeMetalMaterial({ color: '#9fb2c6', roughness: 0.45, metalness: 0.95 });
const rubberMat = makeRubberMaterial('#0d1420');

export function DehumidifierModel({
  enabled,
  online,
  activityLevel,
  gear
}: DeviceVisualProps) {
  const airRef = useRef<THREE.Group>(null);
  const led = online ? (enabled ? '#73dfc6' : '#ffb25c') : '#3e5269';
  const ledMat = makeEmissiveMaterial({ color: led, intensity: enabled ? 1.4 : 0.55 });

  useFrame(({ clock }) => {
    if (!airRef.current) return;
    const pulse = enabled && online ? 0.9 + activityLevel * 0.55 + Math.sin(clock.elapsedTime * (2.6 + gear)) * 0.24 : 0.2;
    airRef.current.scale.set(1, pulse, 1);
  });

  return (
    <group>
      <RoundedBox args={[0.86, 1.08, 0.52]} radius={0.08} smoothness={8} castShadow receiveShadow>
        <primitive object={bodyMat} attach="material" />
      </RoundedBox>

      <RoundedBox args={[0.82, 0.34, 0.48]} radius={0.06} smoothness={8} position={[0, 0.26, 0.02]} castShadow>
        <primitive object={panelMat} attach="material" />
      </RoundedBox>

      <group position={[0, -0.06, 0.27]}>
        {Array.from({ length: 9 }, (_, i) => (
          <mesh key={i} position={[-0.32 + i * 0.08, 0, 0]} castShadow>
            <boxGeometry args={[0.04, 0.72, 0.02]} />
            <primitive object={metalMat} attach="material" />
          </mesh>
        ))}
      </group>

      <mesh position={[0.34, -0.38, 0.2]} castShadow>
        <cylinderGeometry args={[0.06, 0.06, 0.12, 18]} />
        <primitive object={rubberMat} attach="material" />
      </mesh>
      <mesh position={[-0.34, -0.38, 0.2]} castShadow>
        <cylinderGeometry args={[0.06, 0.06, 0.12, 18]} />
        <primitive object={rubberMat} attach="material" />
      </mesh>

      <mesh position={[0.24, 0.48, 0.26]} castShadow>
        <sphereGeometry args={[0.045, 16, 16]} />
        <primitive object={ledMat} attach="material" />
      </mesh>

      <mesh position={[0.05, 0.47, 0.27]} castShadow>
        <boxGeometry args={[0.22, 0.08, 0.02]} />
        <meshStandardMaterial color="#0b1220" roughness={0.35} metalness={0.1} />
      </mesh>
      <mesh position={[0.05, 0.47, 0.282]} castShadow>
        <planeGeometry args={[0.2, 0.06]} />
        <meshBasicMaterial color={new THREE.Color('#2a3952')} transparent opacity={0.55} />
      </mesh>
      <group ref={airRef} position={[0, -0.06, 0.34]}>
        {[-0.18, 0, 0.18].map((x) => (
          <mesh key={x} position={[x, 0, 0]}>
            <boxGeometry args={[0.045, 0.62, 0.01]} />
            <meshBasicMaterial color="#73dfc6" transparent opacity={enabled && online ? 0.16 + activityLevel * 0.18 : 0} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
