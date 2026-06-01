import { RoundedBox } from '@react-three/drei';
import { makeEmissiveMaterial, makeMetalMaterial, makePlasticMaterial } from '../materials';
import type { DeviceVisualProps } from './DeviceModel';

const boxMat = makePlasticMaterial({ color: '#1e2f46', roughness: 0.78 });
const metalMat = makeMetalMaterial({ color: '#a7bbcf', roughness: 0.52, metalness: 0.95 });

export function SoilHeaterModel({ enabled, online, activityLevel }: DeviceVisualProps) {
  const glow = online ? (enabled ? '#ffb25c' : '#536f88') : '#3e5269';
  const glowMat = makeEmissiveMaterial({ color: glow, intensity: enabled ? 0.75 + activityLevel * 0.75 : 0.25 });

  return (
    <group>
      <RoundedBox args={[0.78, 0.34, 0.56]} radius={0.08} smoothness={10} castShadow receiveShadow>
        <primitive object={boxMat} attach="material" />
      </RoundedBox>
      <mesh position={[0, 0.02, 0.29]} castShadow>
        <boxGeometry args={[0.62, 0.2, 0.05]} />
        <primitive object={glowMat} attach="material" />
      </mesh>
      <mesh position={[0.32, -0.06, -0.26]} castShadow>
        <cylinderGeometry args={[0.05, 0.05, 0.3, 18]} />
        <primitive object={metalMat} attach="material" />
      </mesh>
      <mesh position={[-0.32, -0.06, -0.26]} castShadow>
        <cylinderGeometry args={[0.05, 0.05, 0.3, 18]} />
        <primitive object={metalMat} attach="material" />
      </mesh>
    </group>
  );
}
