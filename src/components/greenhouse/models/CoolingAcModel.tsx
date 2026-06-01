import { RoundedBox } from '@react-three/drei';
import { makeEmissiveMaterial, makeMetalMaterial, makePlasticMaterial } from '../materials';
import type { DeviceVisualProps } from './DeviceModel';

const housingMat = makePlasticMaterial({ color: '#20324a', roughness: 0.72 });
const metalMat = makeMetalMaterial({ color: '#a7bbcf', roughness: 0.48, metalness: 0.95 });

export function CoolingAcModel({ enabled, online, activityLevel }: DeviceVisualProps) {
  const led = online ? (enabled ? '#73dfc6' : '#ffb25c') : '#3e5269';
  const ledMat = makeEmissiveMaterial({ color: led, intensity: enabled ? 1 + activityLevel * 0.7 : 0.45 });

  return (
    <group>
      <RoundedBox args={[1.0, 0.58, 0.48]} radius={0.09} smoothness={10} castShadow receiveShadow>
        <primitive object={housingMat} attach="material" />
      </RoundedBox>
      <mesh position={[0, 0.02, 0.26]} castShadow>
        <boxGeometry args={[0.86, 0.36, 0.05]} />
        <meshStandardMaterial color="#0f1b2c" roughness={0.85} metalness={0.1} />
      </mesh>
      {Array.from({ length: 12 }, (_, i) => (
        <mesh key={i} position={[-0.38 + i * 0.07, 0.02, 0.29]} castShadow>
          <boxGeometry args={[0.03, 0.34, 0.02]} />
          <primitive object={metalMat} attach="material" />
        </mesh>
      ))}
      <mesh position={[0.38, 0.22, 0.26]} castShadow>
        <sphereGeometry args={[0.04, 16, 16]} />
        <primitive object={ledMat} attach="material" />
      </mesh>
    </group>
  );
}
