import type {
  Alarm,
  ControlDevice,
  EnvironmentSnapshot,
  LiveDomainData,
  SecurityEvent,
  SensorPoint,
  Zone
} from '../types';

export type SensorPointPatch = Partial<SensorPoint> & Pick<SensorPoint, 'id'>;
export type ControlDevicePatch = Partial<ControlDevice> & Pick<ControlDevice, 'id'>;

export type DeviceAlertPayload = {
  active: boolean;
  co2Risk: boolean;
  label: string;
  updatedAt: string;
};

export type DashboardRealtimePayload = {
  environment?: Partial<EnvironmentSnapshot>;
  zones?: Zone[];
  sensors?: SensorPointPatch[];
  devices?: ControlDevicePatch[];
  domainData?: Partial<LiveDomainData>;
  updatedAt?: string;
  mergeMode?: 'replace' | 'patch';
  deviceAlert?: DeviceAlertPayload;
  liveAlarms?: Alarm[];
  resolvedAlarms?: Record<string, boolean>;
  silencedAlarms?: Record<string, boolean>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function normalizeDashboardPayload(payload: unknown): DashboardRealtimePayload {
  if (!isRecord(payload)) return {};

  return {
    environment: isRecord(payload.environment) ? (payload.environment as Partial<EnvironmentSnapshot>) : undefined,
    zones: Array.isArray(payload.zones) ? (payload.zones as Zone[]) : undefined,
    sensors: Array.isArray(payload.sensors) ? (payload.sensors as SensorPointPatch[]) : undefined,
    devices: Array.isArray(payload.devices) ? (payload.devices as ControlDevicePatch[]) : undefined,
    domainData: isRecord(payload.domainData) ? (payload.domainData as Partial<LiveDomainData>) : undefined,
    updatedAt: typeof payload.updatedAt === 'string' ? payload.updatedAt : undefined,
    mergeMode: payload.mergeMode === 'patch' ? 'patch' : undefined,
    deviceAlert: isRecord(payload.deviceAlert) ? (payload.deviceAlert as DeviceAlertPayload) : undefined,
    liveAlarms: Array.isArray(payload.liveAlarms) ? (payload.liveAlarms as Alarm[]) : undefined,
    resolvedAlarms: isRecord(payload.resolvedAlarms) ? (payload.resolvedAlarms as Record<string, boolean>) : undefined,
    silencedAlarms: isRecord(payload.silencedAlarms) ? (payload.silencedAlarms as Record<string, boolean>) : undefined
  };
}

function mergeById<T extends { id: string }>(current: T[], patch?: Array<Partial<T> & Pick<T, 'id'>>): T[] {
  if (!patch) return current;
  const patchById = new Map(patch.map((item) => [item.id, item]));
  const knownIds = new Set(current.map((item) => item.id));
  const merged = current.map((item) => {
    const next = patchById.get(item.id);
    return next ? { ...item, ...next } : item;
  });
  const newItems = patch.filter((item): item is T => !knownIds.has(item.id) && isCompleteObject(item));
  return newItems.length ? [...merged, ...newItems] : merged;
}

function isCompleteObject<T extends { id: string }>(value: Partial<T> & Pick<T, 'id'>): value is T {
  return Object.keys(value).length > 1;
}

function mergeIncrementalById<T extends { id: string }>(current: T[], patch?: T[], limit = 8): T[] {
  if (!patch) return current;
  const patchIds = new Set(patch.map((item) => item.id));
  return [...patch, ...current.filter((item) => !patchIds.has(item.id))].slice(0, limit);
}

function securityEventGroupId(event: SecurityEvent): string {
  const match = event.id.match(/^(smart-park-alarm-[^-]+)-/);
  return match?.[1] ?? event.id;
}

function mergeSecurityEvents(current: SecurityEvent[], patch?: SecurityEvent[], limit = 8): SecurityEvent[] {
  if (!patch) return current;
  const patchIds = new Set(patch.map((item) => item.id));
  const patchGroups = new Set(patch.map(securityEventGroupId));
  return [
    ...patch,
    ...current.filter((item) => !patchIds.has(item.id) && !patchGroups.has(securityEventGroupId(item)))
  ].slice(0, limit);
}

export function mergeDomainData(
  current: LiveDomainData,
  patch?: Partial<LiveDomainData>,
  mergeMode: DashboardRealtimePayload['mergeMode'] = 'replace'
): LiveDomainData {
  if (!patch) return current;

  if (mergeMode === 'patch') {
    return {
      ...current,
      ...patch,
      water: patch.water ? { ...current.water, ...patch.water } : current.water,
      securityEvents: mergeSecurityEvents(current.securityEvents, patch.securityEvents),
      videoStreams: mergeIncrementalById(current.videoStreams, patch.videoStreams),
      cropDiseases: mergeIncrementalById(current.cropDiseases, patch.cropDiseases),
      deviceSounds: mergeIncrementalById(current.deviceSounds, patch.deviceSounds),
      weatherForecast: patch.weatherForecast ?? current.weatherForecast,
      ndvi: patch.ndvi ? { ...current.ndvi, ...patch.ndvi } : current.ndvi,
      marketPrices: patch.marketPrices ?? current.marketPrices,
      productionHistory: patch.productionHistory ?? current.productionHistory,
      catalog: patch.catalog ?? current.catalog
    };
  }

  // replace 模式：只替换 patch 明确提供的字段，不提供的保留当前值（避免闪现）
  return {
    ...current,
    ...patch,
    catalog: patch.catalog !== undefined ? patch.catalog : current.catalog,
    water: patch.water ? { ...current.water, ...patch.water } : current.water,
    deviceSounds: patch.deviceSounds !== undefined ? patch.deviceSounds : current.deviceSounds,
    securityEvents: patch.securityEvents !== undefined ? patch.securityEvents : current.securityEvents,
    videoStreams: patch.videoStreams !== undefined ? patch.videoStreams : current.videoStreams,
    cropDiseases: patch.cropDiseases !== undefined ? patch.cropDiseases : current.cropDiseases,
    weatherForecast: patch.weatherForecast !== undefined ? patch.weatherForecast : current.weatherForecast,
    ndvi: patch.ndvi ? { ...current.ndvi, ...patch.ndvi } : current.ndvi,
    marketPrices: patch.marketPrices !== undefined ? patch.marketPrices : current.marketPrices,
    productionHistory: patch.productionHistory !== undefined ? patch.productionHistory : current.productionHistory
  };
}
