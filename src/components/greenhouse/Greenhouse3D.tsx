import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, Environment, OrbitControls, Preload } from '@react-three/drei';
import { GreenhouseScene } from './GreenhouseScene';
import { EffectComposer, N8AO, ToneMapping } from '@react-three/postprocessing';
import { SceneLayerDropdown } from './SceneLayerDropdown';

export function Greenhouse3D() {
  return (
    <div className="absolute inset-0">
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{ position: [13.5, 7.4, 17], fov: 38 }}
        gl={{ antialias: true, alpha: true }}
      >
        <color attach="background" args={['#f3ead7']} />
        <Suspense fallback={null}>
          <GreenhouseScene />
          <ContactShadows
            position={[0, 0.01, 0]}
            opacity={0.28}
            scale={32}
            blur={2.2}
            far={18}
            resolution={1024}
            color="#7c6a50"
          />
          <Environment files="/assets/greenhouse/abandoned_greenhouse_1k.hdr" background={false} environmentIntensity={0.42} />
          <EffectComposer multisampling={4}>
            <N8AO aoRadius={0.85} intensity={0.52} distanceFalloff={0.84} />
            <ToneMapping />
          </EffectComposer>
          <Preload all />
        </Suspense>
        <OrbitControls
          makeDefault
          enableDamping
          dampingFactor={0.08}
          target={[0, 2.1, 0]}
          minDistance={7}
          maxDistance={34}
          maxPolarAngle={Math.PI / 2.04}
        />
      </Canvas>
      <div className="pointer-events-none absolute left-4 top-4 rounded-full border border-[rgba(124,106,77,0.2)] bg-[rgba(255,251,242,0.74)] px-4 py-2 text-xs text-[var(--stage-muted)] shadow-sm backdrop-blur-md">
        拖拽巡视温室 · 滚轮缩放 · 点击点位查看详情
      </div>
      <SceneLayerDropdown />
    </div>
  );
}
