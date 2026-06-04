import { create } from 'zustand';
import { mergeDomainData, normalizeDashboardPayload } from '../data/dashboardAdapter';
import { controlDevices, currentEnvironment, liveDomainData, sensors as seedSensors, zones } from '../data/mockData';
import type { DashboardRealtimePayload, DeviceAlertPayload } from '../data/dashboardAdapter';
import type {
  Alarm,
  ControlDevice,
  EnvironmentSnapshot,
  LayerKey,
  LiveDomainData,
  ModuleKey,
  SecurityEvent,
  SelectedTarget,
  SensorPoint,
  StatusLevel,
  Zone
} from '../types';

type LayerState = Record<LayerKey, boolean>;

type RealtimePayload = DashboardRealtimePayload;
type SecurityEventCooldowns = Record<string, number>;
type SecurityEventConfirmations = Record<string, { count: number; lastSeenAt: number }>;
type ConfirmedSecurityEventType = Extract<SecurityEvent['type'], 'flame' | 'smoke' | 'smokeFire'>;

const SECURITY_EVENT_COOLDOWN_MS = 10_000;
const SECURITY_EVENT_MAX_QUEUE_AGE_MS = 12_000;
const SECURITY_EVENT_ACTIVE_TTL_MS = 15_000;
const SECURITY_EVENT_CONFIRMATION_REQUIRED = 3;
const SECURITY_EVENT_CONFIRMATION_WINDOW_MS = 8_000;
const CONFIRMED_SECURITY_EVENT_TYPES: ConfirmedSecurityEventType[] = ['flame', 'smoke', 'smokeFire'];

type AppStore = {
  activeModule: ModuleKey;
  selectedTarget: SelectedTarget;
  layers: LayerState;
  liveEnvironment: EnvironmentSnapshot;
  liveZones: Zone[];
  liveSensors: SensorPoint[];
  liveDevices: ControlDevice[];
  liveDomainData: LiveDomainData;
  liveAlarms: Alarm[];
  liveDeviceAlert: DeviceAlertPayload | null;
  liveUpdatedAt: string;
  liveSequence: number;
  deviceOverrides: Record<string, Partial<ControlDevice>>;
  resolvedAlarms: Record<string, boolean>;
  silencedAlarms: Record<string, boolean>;
  deviceToggling: Record<string, boolean>;
  securityEventCooldowns: SecurityEventCooldowns;
  securityEventConfirmations: SecurityEventConfirmations;
  setActiveModule: (module: ModuleKey) => void;
  selectTarget: (target: SelectedTarget) => void;
  toggleLayer: (layer: LayerKey) => void;
  setLayers: (patch: Partial<LayerState>) => void;
  tickSimulation: () => void;
  applyRealtime: (payload: RealtimePayload) => void;
  updateDevice: (id: string, patch: Partial<ControlDevice>) => void;
  toggleDevice: (id: string) => Promise<void>;
  loadAlarmResolutions: () => Promise<void>;
  loadAlarmSilences: () => Promise<void>;
  resolveAlarm: (id: string) => Promise<void>;
  reopenAlarm: (id: string) => Promise<void>;
  silenceAlarm: (id: string, durationMinutes?: number) => Promise<void>;
  unsilenceAlarm: (id: string) => Promise<void>;
};

const cloneZones = () =>
  zones.map((zone) => ({
    ...zone,
    sensorIds: [...zone.sensorIds],
    deviceIds: [...zone.deviceIds],
    bounds: zone.bounds ? { ...zone.bounds } : undefined
  }));

const cloneSensors = () => seedSensors.map((sensor) => ({ ...sensor }));
const cloneDevices = () => controlDevices.map((device) => ({ ...device }));
const cloneDomainData = (): LiveDomainData => ({
  ...liveDomainData,
  catalog: liveDomainData.catalog.map((item) => ({ ...item })),
  water: { ...liveDomainData.water },
  deviceSounds: liveDomainData.deviceSounds.map((item) => ({ ...item })),
  securityEvents: liveDomainData.securityEvents.map((item) => ({
    ...item,
    coordinate: item.coordinate ? [...item.coordinate] : undefined
  })),
  videoStreams: liveDomainData.videoStreams.map((item) => ({ ...item })),
  cropDiseases: liveDomainData.cropDiseases.map((item) => ({ ...item })),
  weatherForecast: liveDomainData.weatherForecast.map((item) => ({
    ...item,
    temperature: [...item.temperature]
  })),
  ndvi: { ...liveDomainData.ndvi },
  marketPrices: liveDomainData.marketPrices.map((item) => ({ ...item })),
  productionHistory: liveDomainData.productionHistory.map((item) => ({ ...item }))
});

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function round(value: number, digits = 1) {
  return Number(value.toFixed(digits));
}

function jitter(range: number) {
  return (Math.random() - 0.5) * range;
}

function statusByRange(value: number, min: number, max: number): StatusLevel {
  if (value < min || value > max) return 'warning';
  const near = (max - min) * 0.08;
  if (value < min + near || value > max - near) return 'warning';
  return 'normal';
}

function mergePatchesById<T extends { id: string }>(current: T[], patch?: Array<Partial<T> & Pick<T, 'id'>>): T[] {
  if (!patch) return current;
  const patchById = new Map(patch.map((item) => [item.id, item]));
  return current.map((item) => {
    const next = patchById.get(item.id);
    return next ? { ...item, ...next } : item;
  });
}

function compactSnapshotFields<T extends { snapshotDataUrl?: string; snapshotUrl?: string }>(items: T[]) {
  return items.map(({ snapshotDataUrl, ...item }) => ({
    ...item,
    hasSnapshotDataUrl: Boolean(snapshotDataUrl),
    hasSnapshotUrl: Boolean(item.snapshotUrl)
  }));
}

function parseResolvedAlarms(payload: unknown): Record<string, boolean> {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return {};
  const value = (payload as { resolvedAlarms?: unknown }).resolvedAlarms;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};

  return Object.entries(value).reduce<Record<string, boolean>>((merged, [id, resolved]) => {
    if (typeof resolved === 'boolean') merged[id] = resolved;
    return merged;
  }, {});
}

function parseSilencedAlarms(payload: unknown): Record<string, boolean> {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return {};
  const value = (payload as { silencedAlarms?: unknown }).silencedAlarms;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};

  return Object.entries(value).reduce<Record<string, boolean>>((merged, [id, silenced]) => {
    if (typeof silenced === 'boolean') merged[id] = silenced;
    return merged;
  }, {});
}

function parseSecurityEventTimestamp(value?: string): number | undefined {
  if (!value) return undefined;
  const text = value.trim();
  if (!text || text.includes('待同步') || text === '未触发') return undefined;

  const timestamp = Date.parse(text);
  if (Number.isFinite(timestamp)) return timestamp;

  const normalized = text.includes('T') ? text : text.replace(' ', 'T');
  const normalizedTimestamp = Date.parse(normalized);
  return Number.isFinite(normalizedTimestamp) ? normalizedTimestamp : undefined;
}

function getSecurityEventTimestamp(event: SecurityEvent): number | undefined {
  return parseSecurityEventTimestamp(event.occurredAt);
}

function filterFreshIncomingSecurityEvents(
  events: LiveDomainData['securityEvents'] | undefined,
  nowMs: number
): LiveDomainData['securityEvents'] | undefined {
  if (!events) return events;

  const freshEvents = events.filter((event) => {
    if (event.status === 'normal') return true;
    const timestamp = getSecurityEventTimestamp(event);
    if (!timestamp) return true;
    const ageMs = nowMs - timestamp;
    const isStale = ageMs > SECURITY_EVENT_MAX_QUEUE_AGE_MS;
    if (isStale) {
      // eslint-disable-next-line no-console
      console.log('[Store] 🛡️ 安防告警已过期，疑似队列旧消息，已忽略:', event.type, event.label, event.occurredAt);
    }
    return !isStale;
  });

  return freshEvents;
}

function pruneExpiredSecurityEvents(events: LiveDomainData['securityEvents'], nowMs: number): LiveDomainData['securityEvents'] {
  return events.filter((event) => {
    if (event.status === 'normal') return true;
    const timestamp = getSecurityEventTimestamp(event);
    if (!timestamp) return true;
    const expired = nowMs - timestamp > SECURITY_EVENT_ACTIVE_TTL_MS;
    if (expired) {
      // eslint-disable-next-line no-console
      console.log('[Store] 🛡️ 安防告警未刷新，已自动移除:', event.type, event.label, event.occurredAt);
    }
    return !expired;
  });
}

function needsSecurityEventConfirmation(event: SecurityEvent): boolean {
  return event.status !== 'normal' && (event.type === 'flame' || event.type === 'smoke' || event.type === 'smokeFire');
}

function applySecurityEventConfirmation(
  events: LiveDomainData['securityEvents'] | undefined,
  confirmations: SecurityEventConfirmations,
  nowMs: number
): { events: LiveDomainData['securityEvents'] | undefined; confirmations: SecurityEventConfirmations } {
  if (!events) return { events, confirmations };

  const nextConfirmations = { ...confirmations };
  const incomingTypes = new Set(events.map((event) => event.type));
  for (const type of CONFIRMED_SECURITY_EVENT_TYPES) {
    if (!incomingTypes.has(type)) delete nextConfirmations[type];
  }

  const accepted = events.filter((event) => {
    if (!needsSecurityEventConfirmation(event)) return true;

    const previous = nextConfirmations[event.type];
    const count = previous && nowMs - previous.lastSeenAt <= SECURITY_EVENT_CONFIRMATION_WINDOW_MS
      ? previous.count + 1
      : 1;
    nextConfirmations[event.type] = { count, lastSeenAt: nowMs };

    if (count < SECURITY_EVENT_CONFIRMATION_REQUIRED) {
      // eslint-disable-next-line no-console
      console.log('[Store] 🛡️ 安防告警等待三次确认:', event.type, event.label, `${count}/${SECURITY_EVENT_CONFIRMATION_REQUIRED}`);
      return false;
    }

    return true;
  });

  return { events: accepted, confirmations: nextConfirmations };
}

function applySecurityEventCooldown(
  events: LiveDomainData['securityEvents'] | undefined,
  cooldowns: SecurityEventCooldowns,
  nowMs: number
): { events: LiveDomainData['securityEvents'] | undefined; cooldowns: SecurityEventCooldowns } {
  if (!events) return { events, cooldowns };

  const nextCooldowns = { ...cooldowns };
  const accepted = events.filter((event) => {
    if (event.status === 'normal') return true;

    const lastAcceptedAt = nextCooldowns[event.type] ?? 0;
    if (nowMs - lastAcceptedAt < SECURITY_EVENT_COOLDOWN_MS) {
      // eslint-disable-next-line no-console
      console.log('[Store] 🛡️ 同类型安防告警冷却中，已忽略:', event.type, event.label);
      return false;
    }

    nextCooldowns[event.type] = nowMs;
    return true;
  });

  return { events: accepted.length ? accepted : undefined, cooldowns: nextCooldowns };
}

/** 从实时传感器/设备/安防事件动态生成告警列表 */
export function buildAlarmsFromLiveState(
  sensors: SensorPoint[],
  devices: ControlDevice[],
  securityEvents: LiveDomainData['securityEvents'],
  zones: Zone[],
  deviceAlert: DeviceAlertPayload | null,
  now: Date
): Alarm[] {
  const alarms: Alarm[] = [];
  const zoneById = new Map(zones.map((z) => [z.id, z]));

  // 1. 传感器阈值超标告警
  for (const sensor of sensors) {
    if (sensor.status === 'normal' || sensor.status === 'offline') continue;
    const zone = sensor.zoneId ? zoneById.get(sensor.zoneId) : undefined;
    const level: Alarm['level'] = sensor.status === 'critical' ? '紧急' : '一般';
    const typeMap: Record<string, Alarm['type']> = {
      temperature: '温度异常',
      airHumidity: '湿度异常',
      soilHumidity: '土壤湿度异常',
      light: '光照异常',
      co2: '温度异常',
      smoke: '烟雾告警',
      waterLevel: '其他异常'
    };
    const thresholdParts: string[] = [];
    if (typeof sensor.min === 'number') thresholdParts.push(`>= ${sensor.min}${sensor.unit ?? ''}`);
    if (typeof sensor.max === 'number') thresholdParts.push(`<= ${sensor.max}${sensor.unit ?? ''}`);

    alarms.push({
      id: `alarm-sensor-${sensor.id}`,
      level,
      type: typeMap[sensor.type] ?? '其他异常',
      target: sensor.name,
      targetId: sensor.id,
      targetCategory: 'sensor',
      location: zone?.name ?? '智慧大棚',
      currentValue: `${sensor.value}${sensor.unit ?? ''}`,
      threshold: thresholdParts.join(' / ') || '阈值待设定',
      occurredAt: sensor.ts ? new Date(sensor.ts).toLocaleString('zh-CN', { hour12: false }) : now.toLocaleString('zh-CN', { hour12: false }),
      handled: false,
      position: [...sensor.position] as [number, number, number]
    });
  }

  // 2. 设备离线告警
  for (const device of devices) {
    if (device.online) continue;
    alarms.push({
      id: `alarm-device-${device.id}`,
      level: '严重',
      type: '设备离线',
      target: device.name,
      targetId: device.id,
      targetCategory: 'device',
      location: device.name,
      currentValue: '离线',
      threshold: '在线',
      occurredAt: now.toLocaleString('zh-CN', { hour12: false }),
      handled: false,
      position: [...device.position] as [number, number, number]
    });
  }

  // 3. 真实设备告警（alarm/gas → deviceAlert 通道）
  if (deviceAlert?.active) {
    alarms.push({
      id: 'alarm-device-smokefire',
      level: '紧急',
      type: '烟雾告警',
      target: deviceAlert.label,
      targetCategory: 'alarm',
      location: '智慧大棚设备',
      currentValue: deviceAlert.label,
      threshold: '正常',
      occurredAt: deviceAlert.updatedAt,
      handled: false,
      position: [-8.9, 2.1, 8.3] as [number, number, number]
    });
  }

  // 4. 安防事件告警（智慧园区/手机摄像头推送的非正常事件）
  for (const event of securityEvents) {
    if (event.status === 'normal') continue;
    const isSmokeOrFire = event.type === 'smokeFire' || event.type === 'flame' || event.type === 'smoke';
    const alarmType: Alarm['type'] =
      event.type === 'flame'
        ? '火焰告警'
        : event.type === 'smoke' || event.type === 'smokeFire'
          ? '烟雾告警'
          : event.type === 'person' || event.type === 'intrusion' || event.type === 'loitering'
            ? '人员异常'
            : '其他异常';
    const level: Alarm['level'] = isSmokeOrFire || event.status === 'critical' ? '紧急' : '严重';
    alarms.push({
      id: `alarm-security-${event.id}`,
      level,
      type: alarmType,
      target: event.label,
      targetId: event.id,
      targetCategory: 'alarm',
      location: event.location,
      currentValue: event.snapshotLabel ?? event.label,
      threshold: '正常',
      occurredAt: event.occurredAt,
      handled: false,
      position: [0, 2, 0] as [number, number, number],
      snapshotDataUrl: event.snapshotDataUrl,
      snapshotUrl: event.snapshotUrl
    });
  }

  return alarms;
}

function sensorValueFromEnvironment(sensor: SensorPoint, env: EnvironmentSnapshot, base: number) {
  const valueByType: Record<string, number> = {
    airHumidity: env.airHumidity + jitter(2.2),
    soilHumidity: env.soilHumidity + jitter(2),
    light: env.light + jitter(900),
    temperature: env.temperature + jitter(0.6),
    co2: env.co2 + jitter(18),
    smoke: base + jitter(1.2),
    waterLevel: base + jitter(1.6)
  };

  const value = valueByType[sensor.type] ?? base + jitter(Math.max(1, base * 0.02));
  return sensor.type === 'light' || sensor.type === 'co2' ? Math.round(value) : round(value);
}

function nextDeviceState(device: ControlDevice, env: EnvironmentSnapshot): ControlDevice {
  const autoEnabled: Partial<Record<ControlDevice['type'], boolean>> = {
    dehumidifier: env.airHumidity > device.upperLimit,
    humidifier: env.airHumidity < device.lowerLimit,
    irrigationValve: env.soilHumidity < device.lowerLimit,
    growLight: env.light < device.lowerLimit,
    fan: env.temperature > device.upperLimit,
    coolingAc: env.temperature > device.upperLimit + 1,
    soilHeater: env.temperature < device.lowerLimit
  };
  const enabled = device.mode === 'auto' ? Boolean(autoEnabled[device.type]) : device.enabled;
  const power = enabled ? round(device.power * (0.82 + Math.random() * 0.34), 2) : 0;
  const status: StatusLevel = device.online
    ? enabled && device.mode === 'auto'
      ? 'normal'
      : device.status
    : 'offline';

  return {
    ...device,
    enabled,
    power,
    status
  };
}

function nextDomainState(
  domainData: LiveDomainData,
  sequence: number,
  env: EnvironmentSnapshot,
  devices: ControlDevice[],
  sensors: SensorPoint[]
): LiveDomainData {
  const wave = Math.sin(sequence / 6);
  const waterLevel = Math.round(clamp(58 + Math.cos(sequence / 8) * 4 - Math.max(0, 62 - env.soilHumidity) * 0.12, 28, 120));
  const smokeSensor = sensors.find((sensor) => sensor.type === 'smoke');
  const smokeRisk = smokeSensor ? smokeSensor.value > 18 : false;
  // CO₂ > 900ppm 辅助火警检测
  const co2Sensor = sensors.find((sensor) => sensor.type === 'co2');
  const co2Risk = co2Sensor ? co2Sensor.value > 900 : false;
  const fireRisk = smokeRisk || co2Risk;

  return {
    ...domainData,
    water: {
      ...domainData.water,
      tankLevel: waterLevel,
      lowWaterWarning: waterLevel < 35,
      pumpPressure: round(clamp(0.34 + (devices.some((device) => device.type === 'irrigationValve' && device.enabled) ? 0.08 : 0) + jitter(0.02), 0.18, 0.62), 2),
      flowRate: round(clamp(2.6 + (env.soilHumidity < 58 ? 0.8 : 0) + jitter(0.3), 0.4, 5.2), 1),
      dailyUsage: round(clamp(12.6 + sequence * 0.03, 8, 26), 1)
    },
    deviceSounds: domainData.deviceSounds.map((sound) => {
      const device = devices.find((item) => item.id === sound.deviceId);
      const enabledBoost = device?.enabled ? 8 + device.power * 2.2 : 0;
      const decibel = Math.round(clamp(32 + enabledBoost + jitter(5), 25, 76));
      const abnormalLabel = decibel > 58 ? '异响' : sound.abnormalLabel === '振动异常' && decibel > 42 ? '振动异常' : '正常';
      return {
        ...sound,
        decibel,
        abnormalLabel,
        status: abnormalLabel === '正常' ? 'normal' : 'warning'
      };
    }),
    securityEvents: domainData.securityEvents.map((event) => {
      if (event.type === 'smokeFire' || event.type === 'flame' || event.type === 'smoke') {
        return {
          ...event,
          status: fireRisk ? 'critical' : 'normal',
          confidence: Number(clamp(fireRisk ? 0.86 + jitter(0.04) : 0.13 + jitter(0.03), 0, 0.98).toFixed(2)),
          occurredAt: fireRisk ? new Date().toLocaleString('zh-CN', { hour12: false }) : '未触发',
          snapshotLabel: fireRisk ? `${event.label}疑似片段 #F-021` : `无${event.label}`
        };
      }
      if (event.type === 'loitering') {
        return {
          ...event,
          confidence: Number(clamp(0.68 + Math.max(0, wave) * 0.1 + jitter(0.03), 0.46, 0.91).toFixed(2))
        };
      }
      return {
        ...event,
        confidence: Number(clamp(0.08 + Math.max(0, -wave) * 0.08 + jitter(0.02), 0.02, 0.28).toFixed(2))
      };
    }),
    videoStreams: domainData.videoStreams.map((stream, index) => ({
      ...stream,
      fps: Math.round(clamp(stream.fps + jitter(2), 15, 30)),
      latencyMs: Math.round(clamp(90 + index * 18 + jitter(22), 52, 180))
    })),
    cropDiseases: domainData.cropDiseases.map((record) => ({
      ...record,
      confidence: Number(clamp(record.confidence + jitter(0.04), 0.48, 0.96).toFixed(2))
    })),
    ndvi: {
      ...domainData.ndvi,
      value: Number(clamp(0.78 + Math.sin(sequence / 10) * 0.015, 0.62, 0.88).toFixed(2)),
      grade: env.comfortIndex > 78 ? '旺盛' : '正常'
    },
    weatherForecast: domainData.weatherForecast.map((point, index) => ({
      ...point,
      temperature:
        index === 0
          ? [Math.round(env.temperature - 5), Math.round(env.temperature + 4)]
          : point.temperature
    })),
    productionHistory: domainData.productionHistory.map((point, index, list) =>
      index === list.length - 1
        ? {
            ...point,
            avgTemperature: env.temperature,
            avgHumidity: env.airHumidity,
            yieldKg: Math.round(clamp(point.yieldKg + Math.max(0, wave) * 2, 120, 156))
          }
        : point
    )
  };
}

export const useAppStore = create<AppStore>((set) => ({
  activeModule: 'dashboard',
  selectedTarget: { category: 'greenhouse', id: 'greenhouse-main' },
  layers: {
    zones: true,
    sensors: true,
    devices: true,
    alarms: true
  },
  liveEnvironment: currentEnvironment,
  liveZones: cloneZones(),
  liveSensors: cloneSensors(),
  liveDevices: cloneDevices(),
  liveDomainData: cloneDomainData(),
  liveAlarms: [],
  liveDeviceAlert: null,
  liveUpdatedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
  liveSequence: 0,
  deviceOverrides: {},
  resolvedAlarms: {},
  silencedAlarms: {},
  deviceToggling: {},
  securityEventCooldowns: {},
  securityEventConfirmations: {},
  setActiveModule: (module) => set({ activeModule: module }),
  selectTarget: (target) => set({ selectedTarget: target }),
  toggleLayer: (layer) =>
    set((state) => ({
      layers: {
        ...state.layers,
        [layer]: !state.layers[layer]
      }
    })),
  setLayers: (patch) =>
    set((state) => ({
      layers: {
        ...state.layers,
        ...patch
      }
    })),
  tickSimulation: () =>
    set((state) => {
      const nextSequence = state.liveSequence + 1;
      const wave = Math.sin(nextSequence / 5);
      const env: EnvironmentSnapshot = {
        temperature: round(clamp(24.4 + wave * 1.1 + jitter(0.4), 18, 30)),
        airHumidity: Math.round(clamp(71 + Math.cos(nextSequence / 4) * 4 + jitter(2), 40, 90)),
        soilHumidity: Math.round(clamp(60 + Math.sin(nextSequence / 6) * 3 + jitter(1.8), 35, 85)),
        light: Math.round(clamp(36800 + Math.sin(nextSequence / 3) * 2500 + jitter(900), 3000, 65000)),
        co2: Math.round(clamp(685 + Math.cos(nextSequence / 7) * 35 + jitter(14), 380, 1200)),
        windSpeed: round(clamp(1.5 + Math.sin(nextSequence / 4) * 0.45 + jitter(0.12), 0.2, 4.6)),
        radiation: Math.round(clamp(420 + Math.sin(nextSequence / 3.5) * 46 + jitter(16), 100, 700)),
        comfortIndex: Math.round(clamp(82 - Math.abs(wave) * 5 + jitter(2), 55, 98))
      };

      const sensors = state.liveSensors.map((sensor) => {
        const base = seedSensors.find((item) => item.id === sensor.id)?.value ?? sensor.value;
        const value = sensorValueFromEnvironment(sensor, env, base);
        const min = sensor.min ?? Number.NEGATIVE_INFINITY;
        const max = sensor.max ?? Number.POSITIVE_INFINITY;
        const status = Number.isFinite(min) && Number.isFinite(max) ? statusByRange(value, min, max) : 'normal';
        return { ...sensor, value, status, ts: new Date().toISOString() };
      });

      const devices = state.liveDevices.map((device) => {
        const patchedDevice = { ...device, ...state.deviceOverrides[device.id] };
        return nextDeviceState(patchedDevice, env);
      });
      const domainData = nextDomainState(state.liveDomainData, nextSequence, env, devices, sensors);

      return {
        liveSequence: nextSequence,
        liveEnvironment: env,
        liveSensors: sensors,
        liveDevices: devices,
        liveDomainData: domainData,
        liveUpdatedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false })
      };
    }),
  applyRealtime: (payload) =>
    set((state) => {
      const normalizedPayload = normalizeDashboardPayload(payload);
      const now = new Date();
      const nowMs = now.getTime();
      const freshIncomingSecurityEvents = filterFreshIncomingSecurityEvents(
        normalizedPayload.domainData?.securityEvents,
        nowMs
      );
      const securityConfirmationResult = applySecurityEventConfirmation(
        freshIncomingSecurityEvents,
        state.securityEventConfirmations,
        nowMs
      );
      const securityCooldownResult = applySecurityEventCooldown(
        securityConfirmationResult.events,
        state.securityEventCooldowns,
        nowMs
      );
      const nextDomainPatch = normalizedPayload.domainData
        ? {
            ...normalizedPayload.domainData,
            securityEvents: securityCooldownResult.events
          }
        : undefined;
      const nextSequence = state.liveSequence + 1;
      const updatedAt = normalizedPayload.updatedAt ?? new Date().toLocaleTimeString('zh-CN', { hour12: false });
      const mergedDomainData = mergeDomainData(state.liveDomainData, nextDomainPatch, normalizedPayload.mergeMode);
      const nextDomainData: LiveDomainData = {
        ...mergedDomainData,
        securityEvents: pruneExpiredSecurityEvents(mergedDomainData.securityEvents, nowMs)
      };

      // 调试：病虫害数据变更日志
      if (normalizedPayload.domainData?.cropDiseases) {
        // eslint-disable-next-line no-console
        console.log('[Store] 🌱 cropDiseases 已更新:',
          '新增', normalizedPayload.domainData.cropDiseases.length, '条',
          '合并后总数', nextDomainData.cropDiseases.length, '条',
          compactSnapshotFields(nextDomainData.cropDiseases.slice(0, 3)));
      }
      if (securityCooldownResult.events) {
        // eslint-disable-next-line no-console
        console.log('[Store] 🛡️ securityEvents 已更新:',
          '新增', securityCooldownResult.events.length, '条',
          '合并后总数', nextDomainData.securityEvents.length, '条',
          compactSnapshotFields(nextDomainData.securityEvents.slice(0, 3)));
      }

      const nextSensors = mergePatchesById(state.liveSensors, normalizedPayload.sensors);
      const nextDevices = mergePatchesById(state.liveDevices, normalizedPayload.devices);

      return {
        liveSequence: nextSequence,
        liveEnvironment: normalizedPayload.environment
          ? { ...state.liveEnvironment, ...normalizedPayload.environment }
          : state.liveEnvironment,
        liveZones: normalizedPayload.zones ?? state.liveZones,
        liveSensors: nextSensors,
        liveDevices: nextDevices,
        liveDomainData: nextDomainData,
        liveAlarms: buildAlarmsFromLiveState(nextSensors, nextDevices, nextDomainData.securityEvents, state.liveZones, normalizedPayload.deviceAlert ?? state.liveDeviceAlert, now),
        resolvedAlarms: normalizedPayload.resolvedAlarms ?? state.resolvedAlarms,
        silencedAlarms: normalizedPayload.silencedAlarms ?? state.silencedAlarms,
        liveDeviceAlert: normalizedPayload.deviceAlert ?? state.liveDeviceAlert,
        liveUpdatedAt: updatedAt,
        securityEventCooldowns: securityCooldownResult.cooldowns,
        securityEventConfirmations: securityConfirmationResult.confirmations
      };
    }),
  updateDevice: (id, patch) =>
    set((state) => ({
      deviceOverrides: {
        ...state.deviceOverrides,
        [id]: {
          ...state.deviceOverrides[id],
          ...patch
        }
      },
      liveDevices: state.liveDevices.map((device) => (device.id === id ? { ...device, ...patch } : device))
    })),
  toggleDevice: async (id) => {
    const currentDevice = useAppStore.getState().liveDevices.find((d) => d.id === id);
    if (!currentDevice || !currentDevice.online) return;

    const newEnabled = !currentDevice.enabled;

    // 乐观更新：立即更新前端 UI 和 3D 模型
    set((state) => ({
      deviceToggling: { ...state.deviceToggling, [id]: true },
      deviceOverrides: {
        ...state.deviceOverrides,
        [id]: { ...state.deviceOverrides[id], enabled: newEnabled, mode: 'manual' }
      },
      liveDevices: state.liveDevices.map((device) =>
        device.id === id ? { ...device, enabled: newEnabled, mode: 'manual' } : device
      )
    }));

    try {
      const response = await fetch('/api/devices/switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId: id, enabled: newEnabled })
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const result = await response.json();
      // 以后端返回的实际状态为准
      set((state) => ({
        deviceToggling: { ...state.deviceToggling, [id]: false },
        deviceOverrides: {
          ...state.deviceOverrides,
          [id]: { enabled: result.enabled ?? newEnabled, mode: result.mode ?? 'manual' }
        },
        liveDevices: state.liveDevices.map((device) =>
          device.id === id ? { ...device, enabled: result.enabled ?? newEnabled, mode: result.mode ?? 'manual' } : device
        )
      }));
    } catch (err) {
      // 失败时回滚
      // eslint-disable-next-line no-console
      console.error(`[Store] 设备 ${id} 切换失败:`, err);
      set((state) => ({
        deviceToggling: { ...state.deviceToggling, [id]: false },
        deviceOverrides: {
          ...state.deviceOverrides,
          [id]: { ...state.deviceOverrides[id], enabled: !newEnabled, mode: state.deviceOverrides[id]?.mode ?? 'auto' }
        },
        liveDevices: state.liveDevices.map((device) =>
          device.id === id ? { ...device, enabled: !newEnabled, mode: state.deviceOverrides[id]?.mode ?? 'auto' } : device
        )
      }));
    }
  },
  loadAlarmResolutions: async () => {
    try {
      const response = await fetch('/api/alarms/resolutions', {
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      set({ resolvedAlarms: parseResolvedAlarms(data) });
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('[Store] 告警处理状态加载失败:', err);
    }
  },
  loadAlarmSilences: async () => {
    try {
      const response = await fetch('/api/alarms/silences', {
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      set({ silencedAlarms: parseSilencedAlarms(data) });
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('[Store] 告警静默状态加载失败:', err);
    }
  },
  resolveAlarm: async (id) => {
    try {
      const response = await fetch('/api/alarms/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ alarmId: id })
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      set((state) => ({
        resolvedAlarms: {
          ...state.resolvedAlarms,
          [id]: true
        }
      }));
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(`[Store] 告警 ${id} 处理失败:`, err);
    }
  },
  reopenAlarm: async (id) => {
    try {
      const response = await fetch('/api/alarms/reopen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ alarmId: id })
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      set((state) => {
        const resolvedAlarms = { ...state.resolvedAlarms };
        delete resolvedAlarms[id];
        return { resolvedAlarms };
      });
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(`[Store] 告警 ${id} 恢复失败:`, err);
    }
  },
  silenceAlarm: async (id, durationMinutes) => {
    try {
      const response = await fetch('/api/alarms/silence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ alarmId: id, durationMinutes })
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      set((state) => ({
        silencedAlarms: {
          ...state.silencedAlarms,
          [id]: true
        }
      }));
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(`[Store] 告警 ${id} 静默失败:`, err);
    }
  },
  unsilenceAlarm: async (id) => {
    try {
      const response = await fetch('/api/alarms/unsilence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ alarmId: id })
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      set((state) => {
        const silencedAlarms = { ...state.silencedAlarms };
        delete silencedAlarms[id];
        return { silencedAlarms };
      });
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(`[Store] 告警 ${id} 解除静默失败:`, err);
    }
  }
}));
