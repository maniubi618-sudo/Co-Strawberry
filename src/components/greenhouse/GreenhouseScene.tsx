import { Html, Line, Sparkles, Text } from '@react-three/drei';
import { ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { alarms, greenhouseInfo } from '../../data/mockData';
import { getSensorMeta, sensorCatalog } from '../../config/sensorCatalog';
import { useAppStore } from '../../store/useAppStore';
import type { Alarm, ControlDevice, SensorPoint, Vector3Tuple, Zone } from '../../types';
import { sceneTheme } from './sceneTheme';
import { SceneLabel } from './SceneLabel';
import { DeviceModel } from './models/DeviceModel';

const greenhouseSize = {
  width: 17,
  height: 7.2,
  length: 27
};

const plantRows = [-6.2, -4.6, -3, 3, 4.6, 6.2];
const plantZ = Array.from({ length: 14 }, (_, index) => -10.4 + index * 1.6);

const deviceColors: Record<ControlDevice['type'], string> = {
  dehumidifier: '#5d8da0',
  humidifier: '#6aa7a4',
  irrigationValve: '#3f8f9f',
  growLight: '#c58a45',
  fan: '#8c9892',
  coolingAc: '#73a7b4',
  soilHeater: '#b75a4b'
};

const nominalDevicePower: Record<ControlDevice['type'], number> = {
  dehumidifier: 1.8,
  humidifier: 1,
  irrigationValve: 0.25,
  growLight: 3.6,
  fan: 1.2,
  coolingAc: 2.4,
  soilHeater: 1.4
};

const deviceDescriptions: Record<ControlDevice['type'], string> = {
  dehumidifier: '走道除湿机 · 控制棚内湿度',
  humidifier: '雾化加湿器 · 提升空气湿度',
  irrigationValve: '滴灌电磁阀 · 控制苗床供水',
  growLight: 'LED 补光灯 · 补足光照',
  fan: '循环风机 · 推动棚内气流',
  coolingAc: '降温空调 · 高温联动',
  soilHeater: '土壤加热器 · 低温补热'
};

const deviceLayout: Partial<
  Record<
    ControlDevice['type'],
    {
      position: Vector3Tuple;
      rotation?: Vector3Tuple;
      scale?: number;
      labelOffset?: Vector3Tuple;
    }
  >
> = {
  dehumidifier: {
    position: [7.05, 0.78, -8.15],
    rotation: [0, -Math.PI / 2, 0],
    scale: 0.92,
    labelOffset: [0, 0.94, 0]
  },
  irrigationValve: {
    position: [-1.25, 0.86, 10.25],
    rotation: [0, 0, 0],
    scale: 1,
    labelOffset: [0, 0.58, 0]
  },
  growLight: {
    position: [0, 4.65, -2],
    rotation: [0, 0, 0],
    scale: 1.15,
    labelOffset: [0, 0.58, 0]
  },
  fan: {
    position: [-7.32, 2.55, 2.6],
    rotation: [0, Math.PI / 2, 0],
    scale: 1.05,
    labelOffset: [0, 0.74, 0]
  }
};

export function GreenhouseScene() {
  const layers = useAppStore((state) => state.layers);
  const liveZones = useAppStore((state) => state.liveZones);
  const liveSensors = useAppStore((state) => state.liveSensors);
  const liveDevices = useAppStore((state) => state.liveDevices);
  const selectTarget = useAppStore((state) => state.selectTarget);
  const resolvedAlarms = useAppStore((state) => state.resolvedAlarms);
  const selectedTarget = useAppStore((state) => state.selectedTarget);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const activeAlarms = alarms.filter((alarm) => !alarm.handled && !resolvedAlarms[alarm.id]);

  const selectGreenhouse = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    selectTarget({ category: 'greenhouse', id: greenhouseInfo.id });
  };

  return (
    <group>
      <hemisphereLight args={['#fbfaf7', '#536f88', 1.15]} />
      <ambientLight intensity={0.42} />
      <directionalLight
        position={[-8, 13, 9]}
        intensity={2.1}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-bias={-0.00018}
      />
      <pointLight position={[7, 4, -8]} intensity={0.22} color="#fff1c8" />

      <Ground />
      <CultivationBeds />
      <IrrigationNetwork />
      <GreenhouseShell onClick={selectGreenhouse} />
      <GreenhouseSkeleton />
      <EndWalls />
      <ServiceDetails />

      {layers.zones
        ? liveZones.map((zone) => (
            <ZoneMarker key={zone.id} zone={zone} selected={selectedTarget.category === 'zone' && selectedTarget.id === zone.id} />
          ))
        : null}
      {layers.sensors
        ? liveSensors.map((sensor) => (
            <SensorMarker
              key={sensor.id}
              sensor={sensor}
              selected={selectedTarget.category === 'sensor' && selectedTarget.id === sensor.id}
              hovered={hoveredId === sensor.id}
              onHover={setHoveredId}
            />
          ))
        : null}
      {layers.devices
        ? liveDevices.map((device) => (
            <DeviceMarker
              key={device.id}
              device={device}
              selected={selectedTarget.category === 'device' && selectedTarget.id === device.id}
              hovered={hoveredId === device.id}
              onHover={setHoveredId}
            />
          ))
        : null}
      {layers.alarms ? activeAlarms.map((alarm) => <AlarmMarker key={alarm.id} alarm={alarm} />) : null}

      <Sparkles count={14} scale={[16, 4, 24]} size={0.35} speed={0.05} position={[0, 4.2, 0]} color="#fff7d1" />
      <Text
        position={[0, 0.04, -12.2]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontSize={0.34}
        color="#7d715f"
        anchorX="center"
      >
        A1 STRAWBERRY GREENHOUSE
      </Text>
    </group>
  );
}

function Ground() {
  return (
    <group>
      <mesh receiveShadow rotation-x={-Math.PI / 2} position={[0, -0.05, 0]}>
        <planeGeometry args={[28, 38]} />
        <primitive object={sceneTheme.materials.ground} attach="material" />
      </mesh>
      <mesh receiveShadow rotation-x={-Math.PI / 2} position={[0, 0.005, 0]}>
        <planeGeometry args={[2.5, 25]} />
        <primitive object={sceneTheme.materials.aisle} attach="material" />
      </mesh>
      <mesh receiveShadow position={[0, 0.04, 0]}>
        <boxGeometry args={[0.18, 0.08, 22.6]} />
        <meshStandardMaterial color="#a99a7d" roughness={0.86} />
      </mesh>
      {[-12.25, 12.25].map((z) => (
        <mesh key={z} position={[0, 0.08, z]} receiveShadow>
          <boxGeometry args={[20.8, 0.16, 0.24]} />
          <primitive object={sceneTheme.materials.curb} attach="material" />
        </mesh>
      ))}
      {[-10.35, 10.35].map((x) => (
        <mesh key={x} position={[x, 0.08, 0]} receiveShadow>
          <boxGeometry args={[0.24, 0.16, 25]} />
          <primitive object={sceneTheme.materials.curb} attach="material" />
        </mesh>
      ))}
      {[-1.35, 1.35].map((x) => (
        <Line key={x} points={[[x, 0.04, -12.1], [x, 0.04, 12.1]]} color="#8d806a" lineWidth={1} transparent opacity={0.34} />
      ))}
    </group>
  );
}

function CultivationBeds() {
  return (
    <group>
      {plantRows.map((x, rowIndex) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh castShadow receiveShadow position={[0, 0.34, 0]}>
            <boxGeometry args={[1.05, 0.28, 22.7]} />
            <primitive object={sceneTheme.materials.bedFrame} attach="material" />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 0.54, 0]}>
            <boxGeometry args={[0.92, 0.16, 22.45]} />
            <primitive object={sceneTheme.materials.bedDeck} attach="material" />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 0.66, 0]}>
            <boxGeometry args={[0.78, 0.09, 22.2]} />
            <meshStandardMaterial color={sceneTheme.colors.soil} roughness={0.96} />
          </mesh>
          {[-0.4, 0.4].map((edge) => (
            <mesh key={edge} position={[edge, 0.38, 0]} castShadow>
              <boxGeometry args={[0.07, 0.46, 22.7]} />
              <meshStandardMaterial color="#8d7c66" roughness={0.78} metalness={0.08} />
            </mesh>
          ))}
          {[-10.2, -5.4, -0.6, 4.2, 9].map((z) => (
            <group key={z} position={[0, 0.16, z]}>
              {[-0.38, 0.38].map((legX) => (
                <mesh key={legX} position={[legX, 0, 0]} castShadow>
                  <cylinderGeometry args={[0.035, 0.035, 0.55, 10]} />
                  <primitive object={sceneTheme.materials.frame} attach="material" />
                </mesh>
              ))}
            </group>
          ))}
          <mesh position={[0, 0.75, 0]} castShadow>
            <boxGeometry args={[0.055, 0.055, 21.7]} />
            <primitive object={sceneTheme.materials.irrigation} attach="material" />
          </mesh>
          {plantZ.map((z, plantIndex) => (
            <PlantCluster key={`${x}-${z}`} position={[plantIndex % 2 ? 0.24 : -0.24, 0.76, z]} variant={rowIndex + plantIndex} />
          ))}
        </group>
      ))}
    </group>
  );
}

function PlantCluster({ position, variant }: { position: Vector3Tuple; variant: number }) {
  const rotation = (variant % 7) * 0.44;
  const berryCount = variant % 3 === 0 ? 2 : 1;

  return (
    <group position={position} rotation-y={rotation}>
      {[0, 1, 2, 3, 4].map((index) => {
        const angle = (index / 5) * Math.PI * 2;
        return (
          <mesh
            key={index}
            castShadow
            position={[Math.cos(angle) * 0.1, 0.04 + (index % 2) * 0.02, Math.sin(angle) * 0.1]}
            rotation={[0.78, angle, 0]}
            scale={[0.18, 0.045, 0.32]}
          >
            <sphereGeometry args={[1, 14, 8]} />
            <meshStandardMaterial color={index % 2 ? '#4f8f5e' : '#3f7a55'} roughness={0.84} />
          </mesh>
        );
      })}
      {Array.from({ length: berryCount }, (_, index) => (
        <group key={index} position={[index ? 0.1 : -0.08, -0.03, 0.12 + index * 0.03]}>
          <mesh castShadow scale={[0.08, 0.1, 0.08]}>
            <sphereGeometry args={[1, 14, 10]} />
            <meshStandardMaterial color={sceneTheme.colors.strawberry} roughness={0.58} />
          </mesh>
          <mesh position={[0, 0.09, 0]} rotation-x={Math.PI} scale={[0.055, 0.055, 0.055]}>
            <coneGeometry args={[1, 0.9, 5]} />
            <meshStandardMaterial color="#3f7a55" roughness={0.8} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function IrrigationNetwork() {
  return (
    <group>
      <mesh position={[8.65, 0.42, 0]} rotation-x={Math.PI / 2} castShadow>
        <cylinderGeometry args={[0.08, 0.08, 24.4, 16]} />
        <primitive object={sceneTheme.materials.irrigation} attach="material" />
      </mesh>
      <mesh position={[-8.65, 0.42, 0]} rotation-x={Math.PI / 2} castShadow>
        <cylinderGeometry args={[0.08, 0.08, 24.4, 16]} />
        <primitive object={sceneTheme.materials.irrigation} attach="material" />
      </mesh>
      {plantRows.map((x) => (
        <Line
          key={x}
          points={[[x, 0.78, -11], [x, 0.78, 11]]}
          color="#161915"
          lineWidth={2}
          transparent
          opacity={0.74}
        />
      ))}
      <mesh position={[8.95, 0.22, 8.7]} castShadow receiveShadow>
        <cylinderGeometry args={[0.58, 0.58, 0.42, 32]} />
        <primitive object={sceneTheme.materials.water} attach="material" />
      </mesh>
    </group>
  );
}

function GreenhouseShell({ onClick }: { onClick: (event: ThreeEvent<MouseEvent>) => void }) {
  const outerGeometry = useArchShellGeometry(greenhouseSize.width, greenhouseSize.height, greenhouseSize.length);

  return (
    <group>
      <mesh geometry={outerGeometry} onClick={onClick} receiveShadow>
        <primitive object={sceneTheme.materials.glass} attach="material" />
      </mesh>
      {[-8.75, 8.75].map((x) => (
        <group key={x} position={[x, 1.18, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.12, 1.32, 22.4]} />
            <meshPhysicalMaterial color="#e7efdf" transparent opacity={0.16} roughness={0.62} transmission={0.04} depthWrite={false} />
          </mesh>
          <mesh position={[x > 0 ? -0.08 : 0.08, 0.78, 0]} rotation-x={Math.PI / 2} castShadow>
            <cylinderGeometry args={[0.13, 0.13, 22.5, 18]} />
            <meshStandardMaterial color="#d8d0bf" roughness={0.74} metalness={0.08} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function useArchShellGeometry(width: number, height: number, length: number) {
  return useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-width / 2, 0);
    for (let index = 0; index <= 40; index += 1) {
      const angle = Math.PI - (index / 40) * Math.PI;
      shape.lineTo(Math.cos(angle) * (width / 2), Math.sin(angle) * height);
    }
    shape.lineTo(width / 2, 0);
    shape.lineTo(-width / 2, 0);

    const shell = new THREE.ExtrudeGeometry(shape, {
      depth: length,
      bevelEnabled: false,
      steps: 1
    });
    shell.translate(0, 0, -length / 2);
    return shell;
  }, [height, length, width]);
}

function GreenhouseSkeleton() {
  const zPositions = [-12, -8, -4, 0, 4, 8, 12];
  const purlinX = [-7.9, -5.25, -2.65, 0, 2.65, 5.25, 7.9];

  return (
    <group>
      {zPositions.map((z) => (
        <ArchHoop key={z} z={z} radius={0.04} />
      ))}
      {purlinX.map((x) => {
        const y = Math.sqrt(Math.max(0, 1 - (x / 8.5) ** 2)) * 7.05 + 0.05;
        return (
          <mesh key={x} position={[x, y, 0]} castShadow>
            <boxGeometry args={[0.07, 0.07, 26]} />
            <primitive object={sceneTheme.materials.frame} attach="material" />
          </mesh>
        );
      })}
      {[-8.35, 8.35].map((x) => (
        <group key={x}>
          {[-10, -6, -2, 2, 6, 10].map((z) => (
            <mesh key={z} position={[x, 1.85, z]} castShadow>
              <boxGeometry args={[0.09, 3.55, 0.09]} />
              <primitive object={sceneTheme.materials.frame} attach="material" />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function ArchHoop({ z, radius }: { z: number; radius: number }) {
  const curve = useMemo(() => {
    const points: THREE.Vector3[] = [];
    for (let index = 0; index <= 36; index += 1) {
      const angle = Math.PI - (index / 36) * Math.PI;
      points.push(new THREE.Vector3(Math.cos(angle) * 8.5, Math.sin(angle) * 7.2, z));
    }
    return new THREE.CatmullRomCurve3(points);
  }, [z]);

  return (
    <mesh castShadow>
      <tubeGeometry args={[curve, 56, radius, 10, false]} />
      <primitive object={sceneTheme.materials.frame} attach="material" />
    </mesh>
  );
}

function EndWalls() {
  return (
    <group>
      {[-13.5, 13.5].map((z) => (
        <group key={z} position={[0, 0, z]}>
          <mesh position={[0, 1.9, 0]} castShadow receiveShadow>
            <boxGeometry args={[12.5, 3.8, 0.18]} />
            <meshPhysicalMaterial color="#edf3e8" transparent opacity={0.18} roughness={0.62} transmission={0.04} depthWrite={false} />
          </mesh>
          <mesh position={[0, 1.55, z < 0 ? -0.08 : 0.08]} castShadow>
            <boxGeometry args={[2.1, 3.05, 0.14]} />
            <meshStandardMaterial color="#d8c6aa" roughness={0.82} metalness={0.02} />
          </mesh>
          <mesh position={[0, 3.15, 0]} castShadow>
            <boxGeometry args={[4.6, 0.12, 0.24]} />
            <primitive object={sceneTheme.materials.frame} attach="material" />
          </mesh>
          {[-6.2, 6.2].map((x) => (
            <mesh key={x} position={[x, 1.85, 0]} castShadow>
              <boxGeometry args={[0.11, 3.7, 0.24]} />
              <primitive object={sceneTheme.materials.frame} attach="material" />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function ServiceDetails() {
  return (
    <group>
      <mesh position={[-8.7, 0.46, 8.2]} castShadow receiveShadow>
        <boxGeometry args={[2.7, 0.92, 3.8]} />
        <meshStandardMaterial color="#d5c1a0" roughness={0.84} metalness={0.03} />
      </mesh>
      <Text position={[-8.7, 0.96, 8.2]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.18} color="#6f604d" anchorX="center">
        SERVICE
      </Text>
      {[-11.2, 11.2].map((z) => (
        <mesh key={z} position={[0, 0.03, z]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[18.5, 0.45]} />
          <meshBasicMaterial color="#b7a789" transparent opacity={0.18} />
        </mesh>
      ))}
    </group>
  );
}

function ZoneMarker({ zone, selected }: { zone: Zone; selected: boolean }) {
  const selectTarget = useAppStore((state) => state.selectTarget);

  const onClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    selectTarget({ category: 'zone', id: zone.id });
  };

  return (
    <group>
      {zone.bounds?.type === 'box' ? (
        <mesh position={zone.bounds.center} onClick={onClick}>
          <boxGeometry args={zone.bounds.size} />
          <meshStandardMaterial color={sceneTheme.colors.mint} transparent opacity={selected ? 0.09 : 0.026} depthWrite={false} />
        </mesh>
      ) : null}
      {zone.bounds?.type === 'box' ? <ZoneOutline bounds={zone.bounds} selected={selected} /> : null}
      {selected ? <SelectionRing position={zone.position} color={sceneTheme.colors.mint} /> : null}
      <Html position={zone.position} center occlude>
        <button
          className="scene-label pointer-events-auto"
          onClick={(event) => {
            event.stopPropagation();
            selectTarget({ category: 'zone', id: zone.id });
          }}
        >
          <SceneLabel title={zone.name} lines={[zone.kind ?? '分区']} />
        </button>
      </Html>
    </group>
  );
}

function ZoneOutline({ bounds, selected }: { bounds: NonNullable<Zone['bounds']>; selected: boolean }) {
  const [sx, sy, sz] = bounds.size;
  const [cx, cy, cz] = bounds.center;
  const x0 = cx - sx / 2;
  const x1 = cx + sx / 2;
  const y = cy + sy / 2 + 0.04;
  const z0 = cz - sz / 2;
  const z1 = cz + sz / 2;

  return (
    <Line
      points={[[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [x0, y, z0]]}
      color={sceneTheme.colors.mint}
      lineWidth={selected ? 2 : 1}
      transparent
      opacity={selected ? 0.72 : 0.28}
    />
  );
}

function SelectionRing({ position, color }: { position: Vector3Tuple; color: string }) {
  return (
    <mesh rotation-x={-Math.PI / 2} position={[position[0], 0.06, position[2]]}>
      <ringGeometry args={[0.52, 0.82, 48]} />
      <meshBasicMaterial color={color} transparent opacity={0.22} />
    </mesh>
  );
}

function isCoreSensor(type: string) {
  return sensorCatalog.some((meta) => meta.core && meta.type === type);
}

function SensorMarker({
  sensor,
  selected,
  hovered,
  onHover
}: {
  sensor: SensorPoint;
  selected: boolean;
  hovered: boolean;
  onHover: (id: string | null) => void;
}) {
  const selectTarget = useAppStore((state) => state.selectTarget);
  const { camera } = useThree();
  const meta = getSensorMeta(sensor.type);
  const color = sensor.status && sensor.status !== 'normal' ? sceneTheme.colors.amber : meta.color ?? sceneTheme.colors.cyan;
  const dist = camera.position.distanceTo(new THREE.Vector3(...sensor.position));
  const showCore = isCoreSensor(sensor.type) && dist < 23;
  const showLabel = selected || hovered || showCore;
  const hanging = sensor.position[1] > 2.3;
  const tone = sensor.status && sensor.status !== 'normal' ? 'warning' : 'normal';

  return (
    <group position={sensor.position}>
      <group
        onClick={(event) => {
          event.stopPropagation();
          selectTarget({ category: 'sensor', id: sensor.id });
        }}
        onPointerOver={(event) => {
          event.stopPropagation();
          onHover(sensor.id);
        }}
        onPointerOut={() => onHover(null)}
      >
        {hanging ? (
          <mesh position={[0, 0.34, 0]} castShadow>
            <cylinderGeometry args={[0.012, 0.012, 0.7, 8]} />
            <primitive object={sceneTheme.materials.frame} attach="material" />
          </mesh>
        ) : (
          <mesh position={[0, -0.28, 0]} castShadow>
            <cylinderGeometry args={[0.025, 0.025, 0.62, 10]} />
            <primitive object={sceneTheme.materials.frame} attach="material" />
          </mesh>
        )}
        <mesh castShadow position={[0, 0.02, 0]}>
          <boxGeometry args={[0.22, 0.16, 0.16]} />
          <meshStandardMaterial color="#f7f3e8" roughness={0.62} metalness={0.08} />
        </mesh>
        <mesh castShadow position={[0.01, 0.04, 0.09]}>
          <sphereGeometry args={[0.06, 16, 12]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.22} />
        </mesh>
        {selected ? <SelectionRing position={[0, 0, 0]} color={sceneTheme.colors.cyan} /> : null}
      </group>
      {showLabel ? (
        <Html position={[0, 0.42, 0]} center occlude zIndexRange={[20, 0]}>
          <SceneLabel tone={tone} title={meta.label} lines={[`${sensor.value}${sensor.unit ?? meta.unit ?? ''}`, showCore ? null : sensor.name]} />
        </Html>
      ) : null}
    </group>
  );
}

function DeviceMarker({
  device,
  selected,
  hovered,
  onHover
}: {
  device: ControlDevice;
  selected: boolean;
  hovered: boolean;
  onHover: (id: string | null) => void;
}) {
  const selectTarget = useAppStore((state) => state.selectTarget);
  const { camera } = useThree();
  const layout = deviceLayout[device.type];
  const position = layout?.position ?? device.position;
  const rotation = layout?.rotation ?? ([0, 0, 0] as Vector3Tuple);
  const scale = layout?.scale ?? 0.9;
  const labelOffset = layout?.labelOffset ?? ([0, 0.72, 0] as Vector3Tuple);
  const dist = camera.position.distanceTo(new THREE.Vector3(...position));
  const showLabel = selected || hovered || dist < 21;
  const color = device.online ? deviceColors[device.type] ?? sceneTheme.colors.cyan : '#8d8f86';
  const activityLevel = resolveDeviceActivity(device);
  const gear = device.enabled && device.online ? Math.max(1, Math.ceil(activityLevel * 3)) : 0;
  const stateText = !device.online ? '离线' : device.enabled ? `运行 · ${gear}档` : '已关闭';
  const particleColor = device.type === 'growLight' || device.type === 'soilHeater' ? sceneTheme.colors.amber : sceneTheme.colors.mint;

  return (
    <group position={position}>
      {device.enabled && device.online ? (
        <Sparkles
          count={8 + gear * 5}
          scale={[0.85 + gear * 0.14, 0.9 + gear * 0.18, 0.85 + gear * 0.14]}
          size={0.22 + activityLevel * 0.18}
          speed={0.18 + activityLevel * 0.46}
          position={[0, 0.42 + gear * 0.06, 0]}
          color={particleColor}
        />
      ) : null}
      <group
        onClick={(event) => {
          event.stopPropagation();
          selectTarget({ category: 'device', id: device.id });
        }}
        onPointerOver={(event) => {
          event.stopPropagation();
          onHover(device.id);
        }}
        onPointerOut={() => onHover(null)}
      >
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]}>
          <circleGeometry args={[0.54, 40]} />
          <meshBasicMaterial color={color} transparent opacity={selected ? 0.22 : 0.08} />
        </mesh>
        <group rotation={rotation} scale={scale}>
          <DeviceModel device={device} activityLevel={activityLevel} gear={gear} />
        </group>
        <DeviceGearIndicator gear={gear} color={color} mode={device.mode} />
        {selected ? <SelectionRing position={[0, 0, 0]} color={sceneTheme.colors.mint} /> : null}
      </group>
      {showLabel ? (
        <Html position={labelOffset} center zIndexRange={[30, 0]}>
          <SceneLabel
            className="scene-label--device"
            title={device.name}
            lines={[stateText, device.mode === 'auto' ? 'AUTO' : 'MANUAL']}
          />
        </Html>
      ) : null}
    </group>
  );
}

function resolveDeviceActivity(device: ControlDevice) {
  if (!device.enabled || !device.online) return 0;
  const nominalPower = nominalDevicePower[device.type] || Math.max(device.power, 1);
  const effectivePower = device.power > 0 ? device.power : nominalPower * 0.55;
  return Math.min(1, Math.max(0.18, effectivePower / nominalPower));
}

function DeviceGearIndicator({ gear, color, mode }: { gear: number; color: string; mode: ControlDevice['mode'] }) {
  return (
    <group position={[0, 0.12, -0.62]}>
      {[1, 2, 3].map((level) => (
        <mesh key={level} position={[-0.12 + level * 0.08, 0.025 * level, 0]}>
          <boxGeometry args={[0.045, 0.05 + level * 0.035, 0.035]} />
          <meshBasicMaterial
            color={level <= gear ? color : '#8d8f86'}
            transparent
            opacity={level <= gear ? (mode === 'auto' ? 0.92 : 0.72) : 0.22}
          />
        </mesh>
      ))}
    </group>
  );
}

function AlarmMarker({ alarm }: { alarm: Alarm }) {
  const selectTarget = useAppStore((state) => state.selectTarget);
  const pulseRef = useRef<THREE.Mesh>(null);
  const tone = alarm.level === '紧急' || alarm.level === '严重' ? sceneTheme.colors.coral : sceneTheme.colors.amber;

  useFrame(({ clock }) => {
    const pulse = 1 + Math.sin(clock.elapsedTime * 2.4) * 0.12;
    if (pulseRef.current) {
      pulseRef.current.scale.setScalar(pulse);
    }
  });

  return (
    <group position={alarm.position}>
      <mesh
        ref={pulseRef}
        rotation-x={-Math.PI / 2}
        onClick={(event) => {
          event.stopPropagation();
          selectTarget({ category: 'alarm', id: alarm.id });
        }}
      >
        <ringGeometry args={[0.24, 0.4, 36]} />
        <meshBasicMaterial color={tone} transparent opacity={0.78} />
      </mesh>
      <mesh position={[0, 0.32, 0]} castShadow>
        <coneGeometry args={[0.16, 0.38, 3]} />
        <meshStandardMaterial color={tone} emissive={tone} emissiveIntensity={0.15} />
      </mesh>
      <Html position={[0, 0.58, 0]} center zIndexRange={[35, 0]}>
        <SceneLabel tone="alarm" className="scene-label--alarm-compact" title={`${alarm.level}告警`} lines={[alarm.type]} />
      </Html>
    </group>
  );
}
