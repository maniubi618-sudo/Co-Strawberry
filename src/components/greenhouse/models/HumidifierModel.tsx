import { RoundedBox } from '@react-three/drei';
import { makeEmissiveMaterial, makeMetalMaterial, makePlasticMaterial, makeRubberMaterial } from '../materials';
import type { DeviceVisualProps } from './DeviceModel';

const bodyMat = makePlasticMaterial({ color: '#22354f', roughness: 0.76 });
const metalMat = makeMetalMaterial({ color: '#a5b8cc', roughness: 0.5, metalness: 0.95 });
const rubberMat = makeRubberMaterial('#0d1420');

export function HumidifierModel({ enabled, online, activityLevel }: DeviceVisualProps) {
  const led = online ? (enabled ? '#73dfc6' : '#ffb25c') : '#3e5269';
  const ledMat = makeEmissiveMaterial({ color: led, intensity: enabled ? 1.1 + activityLevel * 0.8 : 0.55 });

  return (
    <group>
      <RoundedBox args={[0.74, 0.92, 0.5]} radius={0.08} smoothness={8} castShadow receiveShadow>
        <primitive object={bodyMat} attach="material" />
      </RoundedBox>

      <RoundedBox args={[0.6, 0.52, 0.44]} radius={0.08} smoothness={8} position={[0, -0.14, 0]} castShadow>
        <meshStandardMaterial color="#0f1b2c" roughness={0.55} metalness={0.05} />
      </RoundedBox>

      <mesh position={[0, 0.42, 0.18]} castShadow>
        <cylinderGeometry args={[0.12, 0.12, 0.18, 24]} />
        <primitive object={metalMat} attach="material" />
      </mesh>
      <mesh position={[0, 0.52, 0.18]} castShadow>
        <cylinderGeometry args={[0.08, 0.14, 0.09, 24]} />
        <primitive object={metalMat} attach="material" />
      </mesh>

      <mesh position={[0.24, 0.36, 0.26]} castShadow>
        <sphereGeometry args={[0.04, 16, 16]} />
        <primitive object={ledMat} attach="material" />
      </mesh>

      <mesh position={[0.28, -0.38, 0.18]} castShadow>
        <cylinderGeometry args={[0.055, 0.055, 0.12, 18]} />
        <primitive object={rubberMat} attach="material" />
      </mesh>
      <mesh position={[-0.28, -0.38, 0.18]} castShadow>
        <cylinderGeometry args={[0.055, 0.055, 0.12, 18]} />
        <primitive object={rubberMat} attach="material" />
      </mesh>
    </group>
  );
}
