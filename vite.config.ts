import type { ServerResponse } from 'node:http';
import * as path from 'node:path';
import * as os from 'node:os';
import * as fs from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { adaptAgriculturePayload } from './src/data/agricultureAdapter';
import { adaptRealDevicePayload } from './src/data/realDeviceAdapter';
import { adaptSmartParkPayload } from './src/data/smartParkAdapter';
import { controlDevices as mockDevices, sensors as mockSensors, zones as mockZones } from './src/data/mockData';
import type { DashboardRealtimePayload, DeviceAlertPayload } from './src/data/dashboardAdapter';
import { buildAlarmsFromLiveState } from './src/store/useAppStore';
import type { ControlDevice, SensorPoint } from './src/types';

const realDeviceSource = process.env.REALTIME_SOURCE_URL ?? 'http://172.26.139.11/json';
const realDeviceTimeoutMs = Number(process.env.REALTIME_SOURCE_TIMEOUT_MS ?? 2500);
const secondaryRealtimeTimeoutMs = Number(process.env.SECONDARY_REALTIME_TIMEOUT_MS ?? 100);
const realFanControlSource = process.env.REAL_FAN_CONTROL_URL ?? 'http://172.26.139.127';
const realFanControlTimeoutMs = Number(process.env.REAL_FAN_CONTROL_TIMEOUT_MS ?? 5000);
const realLightControlSource = process.env.REAL_LIGHT_CONTROL_URL ?? new URL(realDeviceSource).origin;
const realPumpControlSource = process.env.REAL_PUMP_CONTROL_URL ?? realFanControlSource;
const realAccessoryControlTimeoutMs = Number(process.env.REAL_ACCESSORY_CONTROL_TIMEOUT_MS ?? 1500);
const agricultureSource = process.env.AGRICULTURE_SYNC_URL ?? 'http://127.0.0.1:8001/system/api/realtime/strawberry-sync/';
const agricultureProvince = process.env.AGRICULTURE_SYNC_PROVINCE ?? '海南';
const agricultureTimeoutMs = Number(process.env.AGRICULTURE_SYNC_TIMEOUT_MS ?? 6000);
// 手机摄像头连接在 HTTPS 后端(8443)；HTTP 后端(8089)的 phone_camera_manager 是独立实例
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'; // 自签名证书
const smartParkSource = process.env.SMART_PARK_SOURCE_URL ?? 'http://127.0.0.1:5175';
const smartParkTimeoutMs = Number(process.env.SMART_PARK_TIMEOUT_MS ?? 8000);
const smartParkSecurityAlarmSinceHours = Number(process.env.SMART_PARK_SECURITY_ALARM_SINCE_HOURS ?? 24);
const smartParkCropAlarmMaxAgeMinutes = Number(process.env.SMART_PARK_CROP_ALARM_MAX_AGE_MINUTES ?? 30);
const smartParkCropAlarmMinTimestamp = Number(process.env.SMART_PARK_CROP_ALARM_MIN_TIMESTAMP ?? 0);

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

// 后端内存中的设备开关状态（重启丢失，后续可接入数据库）
const deviceSwitchStates = new Map<string, {
  enabled: boolean;
  mode: ControlDevice['mode'];
  switchedAt: string;
  online?: boolean;
  status?: ControlDevice['status'];
}>();
const alarmResolutionStates = new Map<string, { resolved: boolean; resolvedAt?: string }>();
const alarmSilenceStates = new Map<string, { silenced: boolean; silencedAt?: string; expiresAt?: string }>();
const alarmFirstSeenAt = new Map<string, string>();
const alarmLastSnapshot = new Map<string, any>();
const alarmClearedAt = new Map<string, number>();
const ALARM_GRACE_PERIOD_MS = 30_000;

// 持久化文件路径
const ALARM_STATE_FILE = path.join(os.homedir(), '.openclaw', 'qqbot', 'data', 'alarm_server_state.json');

function loadAlarmServerState() {
  try {
    const raw = fs.readFileSync(ALARM_STATE_FILE, 'utf-8');
    const data = JSON.parse(raw);
    if (data.resolutions) {
      for (const [id, state] of Object.entries(data.resolutions)) {
        alarmResolutionStates.set(id, state as { resolved: boolean; resolvedAt?: string });
      }
    }
    if (data.silences) {
      for (const [id, state] of Object.entries(data.silences)) {
        alarmSilenceStates.set(id, state as { silenced: boolean; silencedAt?: string; expiresAt?: string });
      }
    }
  } catch {
    // 文件不存在或格式错误，忽略
  }
}

function saveAlarmServerState() {
  try {
    const dir = path.dirname(ALARM_STATE_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const data = {
      resolutions: Object.fromEntries(alarmResolutionStates),
      silences: Object.fromEntries(alarmSilenceStates),
      savedAt: new Date().toISOString()
    };
    fs.writeFileSync(ALARM_STATE_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } catch {
    // 写入失败忽略
  }
}

type RealFanBoardState = {
  enabled: boolean;
  mode: ControlDevice['mode'];
  raw: Record<string, unknown>;
};

type RealSwitchState = RealFanBoardState & {
  online?: boolean;
  status?: ControlDevice['status'];
};

function mergeRealtimePayloads(payloads: DashboardRealtimePayload[]): DashboardRealtimePayload {
  return payloads.reduce<DashboardRealtimePayload>((merged, payload) => ({
    ...merged,
    ...payload,
    environment: { ...merged.environment, ...payload.environment },
    sensors: [...(merged.sensors ?? []), ...(payload.sensors ?? [])],
    devices: [...(merged.devices ?? []), ...(payload.devices ?? [])],
    domainData: {
      ...merged.domainData,
      ...payload.domainData,
      water: payload.domainData?.water
        ? { ...merged.domainData?.water, ...payload.domainData.water }
        : merged.domainData?.water,
      ndvi: payload.domainData?.ndvi
        ? { ...merged.domainData?.ndvi, ...payload.domainData.ndvi }
        : merged.domainData?.ndvi
    },
    updatedAt: payload.updatedAt ?? merged.updatedAt
  }), {});
}

function isCompleteSensorPoint(sensor: Partial<SensorPoint> & Pick<SensorPoint, 'id'>): sensor is SensorPoint {
  return typeof sensor.name === 'string'
    && typeof sensor.type === 'string'
    && typeof sensor.position !== 'undefined'
    && typeof sensor.value === 'number';
}

function mergeSensorsForAlarmState(patches?: DashboardRealtimePayload['sensors']): SensorPoint[] {
  if (!patches?.length) return mockSensors.map((sensor) => ({ ...sensor }));

  const patchById = new Map(patches.map((sensor) => [sensor.id, sensor]));
  const knownIds = new Set(mockSensors.map((sensor) => sensor.id));
  const mergedSensors = mockSensors.map((sensor) => ({
    ...sensor,
    ...patchById.get(sensor.id)
  }));
  const newSensors = patches.filter((sensor): sensor is SensorPoint => !knownIds.has(sensor.id) && isCompleteSensorPoint(sensor));

  return [...mergedSensors, ...newSensors];
}

function isCompleteControlDevice(device: Partial<ControlDevice> & Pick<ControlDevice, 'id'>): device is ControlDevice {
  return typeof device.name === 'string'
    && typeof device.type === 'string'
    && typeof device.position !== 'undefined'
    && typeof device.online === 'boolean'
    && typeof device.enabled === 'boolean';
}

function mergeDevicesForAlarmState(patches?: DashboardRealtimePayload['devices']): ControlDevice[] {
  if (!patches?.length) return mockDevices.map((device) => ({ ...device }));

  const patchById = new Map(patches.map((device) => [device.id, device]));
  const knownIds = new Set(mockDevices.map((device) => device.id));
  const mergedDevices = mockDevices.map((device) => ({
    ...device,
    ...patchById.get(device.id)
  }));
  const newDevices = patches.filter((device): device is ControlDevice => !knownIds.has(device.id) && isCompleteControlDevice(device));

  return [...mergedDevices, ...newDevices];
}

async function fetchJson(url: string, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    });
    const text = await response.text();

    if (!response.ok) {
      throw new Error(`upstream responded with HTTP ${response.status}`);
    }

    return JSON.parse(text);
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchText(url: string, timeoutMs: number): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: '*/*' }
    });
    const text = await response.text();

    if (!response.ok) {
      throw new Error(`upstream responded with HTTP ${response.status}`);
    }

    return text;
  } finally {
    clearTimeout(timeout);
  }
}

async function withSoftTimeout<T>(promise: Promise<T>, timeoutMs: number, fallback: T, label: string): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((resolve) => {
        timeout = setTimeout(() => {
          console.warn(`[Realtime API] ${label} 同步较慢，先返回主板实时数据`);
          resolve(fallback);
        }, timeoutMs);
      })
    ]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

function toBoolean(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['on', 'open', 'running', 'true', '1', 'enabled'].includes(normalized)) return true;
    if (['off', 'close', 'closed', 'stop', 'stopped', 'false', '0', 'disabled'].includes(normalized)) return false;
  }
  return undefined;
}

function resolvedAlarmResponse() {
  const items = Array.from(alarmResolutionStates.entries())
    .filter(([, state]) => state.resolved)
    .map(([alarmId, state]) => ({ alarmId, ...state }));
  const resolvedAlarms = items.reduce<Record<string, boolean>>((merged, item) => {
    merged[item.alarmId] = true;
    return merged;
  }, {});

  return {
    success: true,
    resolvedAlarms,
    items
  };
}

function pruneExpiredAlarmSilences(now = Date.now()) {
  for (const [alarmId, state] of alarmSilenceStates.entries()) {
    if (state.silenced && state.expiresAt && Date.parse(state.expiresAt) <= now) {
      alarmSilenceStates.delete(alarmId);
    }
  }
}

function silencedAlarmResponse() {
  pruneExpiredAlarmSilences();
  const items = Array.from(alarmSilenceStates.entries())
    .filter(([, state]) => state.silenced)
    .map(([alarmId, state]) => ({ alarmId, ...state }));
  const silencedAlarms = items.reduce<Record<string, boolean>>((merged, item) => {
    merged[item.alarmId] = true;
    return merged;
  }, {});

  return {
    success: true,
    silencedAlarms,
    items
  };
}

function parseAlarmControlBody(body: string): { alarmId?: unknown; durationMinutes?: unknown } | undefined {
  try {
    return JSON.parse(body) as { alarmId?: unknown; durationMinutes?: unknown };
  } catch {
    return undefined;
  }
}

function alarmSilenceExpiresAt(durationMinutes: unknown): string | undefined {
  if (durationMinutes === undefined) return undefined;
  const value = typeof durationMinutes === 'string' ? Number(durationMinutes) : durationMinutes;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return undefined;
  return new Date(Date.now() + value * 60 * 1000).toISOString();
}

function realFanCommandUrl(cmd: 'on' | 'off' | 'status'): string {
  const url = new URL('/fan', realFanControlSource.replace(/\/$/, ''));
  url.searchParams.set('cmd', cmd);
  return url.toString();
}

function realDeviceCommandUrl(source: string, pathName: string, cmd: 'on' | 'off' | 'status'): string {
  const url = new URL(pathName, source.replace(/\/$/, ''));
  url.searchParams.set('cmd', cmd);
  return url.toString();
}

function realFanStatusUrls(): string[] {
  const baseUrl = realFanControlSource.replace(/\/$/, '');
  return [
    new URL('/status', baseUrl).toString(),
    new URL('/json', baseUrl).toString(),
    realFanCommandUrl('status')
  ];
}

function parseRealFanBoardPayload(payload: unknown): RealFanBoardState {
  if (!isRecord(payload)) {
    throw new Error('风扇控制板返回格式不是 JSON 对象');
  }

  const enabled = toBoolean(payload.fan);
  if (enabled === undefined) {
    throw new Error('风扇控制板返回缺少 fan 状态');
  }

  return {
    enabled,
    mode: payload.mode === 'auto' || payload.mode === 'manual'
      ? payload.mode
      : payload.fanMode === 'auto' || payload.fanMode === 'manual'
        ? payload.fanMode
        : 'manual',
    raw: payload
  };
}

function parseRealFanBoardText(text: string): RealFanBoardState | undefined {
  try {
    return parseRealFanBoardPayload(JSON.parse(text));
  } catch {
    return undefined;
  }
}

function parseBooleanKeyPayload(payload: unknown, key: string): boolean | undefined {
  if (!isRecord(payload)) return undefined;
  return toBoolean(payload[key]);
}

function parseSwitchText(text: string, key: string): RealSwitchState | undefined {
  try {
    const payload = JSON.parse(text);
    const enabled = parseBooleanKeyPayload(payload, key);
    if (enabled === undefined) return undefined;
    return {
      enabled,
      mode: 'manual',
      online: true,
      status: 'normal',
      raw: isRecord(payload) ? payload : { [key]: enabled }
    };
  } catch {
    return undefined;
  }
}

function sendNoReplyCommand(url: string, timeoutMs: number, name: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  void fetch(url, {
    signal: controller.signal,
    headers: { Accept: '*/*' }
  })
    .catch((err) => {
      console.warn(`[Device API] ${name} 命令无回包`, err);
    })
    .finally(() => {
      clearTimeout(timeout);
    });
}

function switchNoReplyDevice({
  enabled,
  name,
  source,
  pathName
}: {
  enabled: boolean;
  name: string;
  source: string;
  pathName: string;
}): RealSwitchState {
  const commandUrl = realDeviceCommandUrl(source, pathName, enabled ? 'on' : 'off');
  sendNoReplyCommand(commandUrl, realAccessoryControlTimeoutMs, name);
  return {
    enabled,
    mode: 'manual',
    online: true,
    status: 'normal',
    raw: {
      commandUrl,
      noReply: true,
      assumedState: enabled
    }
  };
}

async function fetchRealFanBoardStatus(): Promise<RealFanBoardState> {
  const errors: string[] = [];
  for (const url of realFanStatusUrls()) {
    try {
      const text = await fetchText(url, realFanControlTimeoutMs);
      const state = parseRealFanBoardText(text);
      if (state) return state;
      errors.push(`${url}: 非 JSON 状态响应`);
    } catch (err) {
      errors.push(`${url}: ${err instanceof Error ? err.message : 'unknown error'}`);
    }
  }

  throw new Error(`风扇控制板状态读取失败：${errors.join('；')}`);
}

async function switchRealFanBoard(enabled: boolean): Promise<RealFanBoardState> {
  let commandError: unknown;

  try {
    const commandText = await fetchText(realFanCommandUrl(enabled ? 'on' : 'off'), realFanControlTimeoutMs);
    const commandState = parseRealFanBoardText(commandText);
    if (commandState) return commandState;
  } catch (err) {
    commandError = err;
  }

  if (commandError) {
    console.warn('[Device API] 风扇命令无回执，先按点击状态更新界面', commandError);
    return {
      enabled,
      mode: 'manual',
      raw: {
        commandError: commandError instanceof Error ? commandError.message : 'unknown command error',
        assumedState: enabled
      }
    };
  }

  try {
    return await fetchRealFanBoardStatus();
  } catch (err) {
    console.warn('[Device API] 风扇命令已下发，但状态读取失败', err);
    return {
      enabled,
      mode: 'manual',
      raw: {
        statusReadError: err instanceof Error ? err.message : 'unknown status read error',
        assumedState: enabled
      }
    };
  }
}

async function switchRealAccessoryDevice({
  enabled,
  name,
  source,
  pathName,
  stateKey,
  tolerateCommandError = false
}: {
  enabled: boolean;
  name: string;
  source: string;
  pathName: string;
  stateKey: string;
  tolerateCommandError?: boolean;
}): Promise<RealSwitchState> {
  const commandUrl = realDeviceCommandUrl(source, pathName, enabled ? 'on' : 'off');
  let commandError: unknown;

  try {
    const commandText = await fetchText(commandUrl, realAccessoryControlTimeoutMs);
    const commandState = parseSwitchText(commandText, stateKey);
    if (commandState) return commandState;
  } catch (err) {
    commandError = err;
    if (!tolerateCommandError) {
      throw err;
    }
  }

  try {
    const statusPayload = await fetchJson(realDeviceSource, realDeviceTimeoutMs);
    const statusEnabled = parseBooleanKeyPayload(statusPayload, stateKey);
    if (statusEnabled !== undefined && !commandError) {
      return {
        enabled: statusEnabled,
        mode: 'manual',
        online: true,
        status: 'normal',
        raw: isRecord(statusPayload) ? statusPayload : { [stateKey]: statusEnabled }
      };
    }
  } catch (err) {
    console.warn(`[Device API] ${name} 状态读取失败`, err);
  }

  if (commandError) {
    console.warn(`[Device API] ${name} 命令已尝试下发，但未读到响应`, commandError);
  }

  return {
    enabled,
    mode: 'manual',
    online: true,
    status: 'normal',
    raw: {
      commandUrl,
      commandError: commandError instanceof Error ? commandError.message : undefined,
      assumedState: enabled
    }
  };
}

function agricultureUrl(modules: string): string {
  const url = new URL(agricultureSource);
  url.searchParams.set('province', agricultureProvince);
  url.searchParams.set('modules', modules);
  return url.toString();
}

function alarmRowsFromPayload(payload: unknown): Record<string, unknown>[] {
  const data = isRecord(payload) && isRecord(payload.data) ? payload.data : payload;
  if (!isRecord(data)) return [];
  return Array.isArray(data.rows) ? data.rows.filter(isRecord) : [];
}

function combineAlarmPayloads(payloads: unknown[]): unknown {
  const rows = payloads.flatMap(alarmRowsFromPayload);
  return {
    code: 1,
    msg: '操作成功',
    data: {
      total: rows.length,
      rows: rows.slice(0, 10)
    }
  };
}

async function fetchAgriculturePayload(): Promise<DashboardRealtimePayload> {
  const moduleRequests = ['weather', 'market', 'crop'].map(async (moduleName) => {
    try {
      return await fetchJson(agricultureUrl(moduleName), agricultureTimeoutMs);
    } catch (err) {
      console.warn(`[Realtime API] 农业后端 ${moduleName} 同步失败`, err);
      return {};
    }
  });

  const modulePayloads = await Promise.all(moduleRequests);
  const combinedPayload = modulePayloads.reduce<Record<string, unknown>>((merged, payload) => {
    if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
      return { ...merged, ...(payload as Record<string, unknown>) };
    }
    return merged;
  }, {});

  return adaptAgriculturePayload(combinedPayload);
}

async function fetchSmartParkPayload(): Promise<DashboardRealtimePayload> {
  const baseUrl = smartParkSource.replace(/\/$/, '');
  const recentAllAlarmUrl = `${baseUrl}/api/v1/alarms/recent_unresolved?limit=10&since_hours=${smartParkSecurityAlarmSinceHours}`;
  const recentSecurityAlarmUrl = (alarmType: number) =>
    `${baseUrl}/api/v1/alarms/recent_unresolved?limit=10&since_hours=${smartParkSecurityAlarmSinceHours}&alarm_type=${alarmType}`;

  // 只从 8443 拉取安防告警 + 摄像头状态；作物病害由 bridge 直推。
  // 后端 recent_unresolved 最大 limit=10，大量病害(type=3)会挤掉安防记录，所以按安防类型分别拉取。
  const [cameraStatus, ...securityAlarmPayloads] = await Promise.all([
    fetchJson(`${baseUrl}/api/v1/camera_infos/phone_camera/status`, smartParkTimeoutMs).catch((err) => {
      console.warn('[Realtime API] 手机摄像头状态同步失败', err);
      return undefined;
    }),
    fetchJson(recentAllAlarmUrl, smartParkTimeoutMs).catch((err) => {
      console.warn('[Realtime API] 全量告警(5175)同步失败', err);
      return undefined;
    }),
    ...[0, 1, 2].map((alarmType) =>
      fetchJson(recentSecurityAlarmUrl(alarmType), smartParkTimeoutMs).catch((err) => {
        console.warn(`[Realtime API] 安防告警(type=${alarmType})同步失败`, err);
        return undefined;
      })
    )
  ]);
  const recentAlarms = combineAlarmPayloads(securityAlarmPayloads);

  return adaptSmartParkPayload(
    { cameraStatus, recentAlarms },
    {
      includeCropDiseases: false,  // 作物病害由 bridge 直推，不走数据库
      maxCropAlarmAgeMinutes: smartParkCropAlarmMaxAgeMinutes,
      minCropAlarmTimestamp: smartParkCropAlarmMinTimestamp
    }
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}


export default defineConfig({
  plugins: [
    react(),
    {
      name: 'device-switch-api',
      configureServer(server) {
        // 设备开关接口
        server.middlewares.use('/api/devices/switch', (req, res) => {
          if (req.method !== 'POST') {
            sendJson(res, 405, { error: 'Method Not Allowed' });
            return;
          }

          let body = '';
          req.on('data', (chunk: Buffer) => {
            body += chunk.toString();
          });
          req.on('end', async () => {
            let requestBody: { deviceId?: unknown; enabled?: unknown };
            try {
              requestBody = JSON.parse(body);
            } catch {
              sendJson(res, 400, { error: '请求体 JSON 解析失败' });
              return;
            }

            try {
              const { deviceId, enabled } = requestBody;
              if (typeof deviceId !== 'string' || !deviceId || typeof enabled !== 'boolean') {
                sendJson(res, 400, { error: '缺少 deviceId 或 enabled 参数' });
                return;
              }

              let actualEnabled = enabled;
              let actualMode: ControlDevice['mode'] = 'manual';
              let hardwareState: Record<string, unknown> | undefined;

              if (deviceId === 'device-fan-1') {
                const fanState = switchNoReplyDevice({
                  enabled,
                  name: '风扇',
                  source: realFanControlSource,
                  pathName: '/fan'
                });
                actualEnabled = fanState.enabled;
                actualMode = fanState.mode;
                hardwareState = fanState.raw;
              } else if (deviceId === 'device-growlight-1') {
                const lightState = await switchRealAccessoryDevice({
                  enabled,
                  name: '补光灯',
                  source: realLightControlSource,
                  pathName: '/light',
                  stateKey: 'light'
                });
                actualEnabled = lightState.enabled;
                actualMode = lightState.mode;
                hardwareState = lightState.raw;
              } else if (deviceId === 'device-irrigation-1') {
                const pumpState = await switchRealAccessoryDevice({
                  enabled,
                  name: '水泵',
                  source: realPumpControlSource,
                  pathName: '/pump',
                  stateKey: 'pump'
                });
                actualEnabled = pumpState.enabled;
                actualMode = pumpState.mode;
                hardwareState = pumpState.raw;
              }

              // 持久化设备开关状态
              const switchedAt = new Date().toISOString();
              deviceSwitchStates.set(deviceId, {
                enabled: actualEnabled,
                mode: actualMode,
                switchedAt,
                online: true,
                status: 'normal'
              });

              const ts = new Date().toLocaleTimeString('zh-CN', { hour12: false });
              // eslint-disable-next-line no-console
              console.log(`[Device API] ${ts}  设备 ${deviceId} → ${actualEnabled ? '开启' : '关闭'}`);

              sendJson(res, 200, {
                success: true,
                deviceId,
                enabled: actualEnabled,
                mode: actualMode,
                switchedAt,
                hardwareState
              });
            } catch (err) {
              const message = err instanceof Error ? err.message : '设备开关失败';
              sendJson(res, 502, { error: message });
            }
          });
        });
      }
    },
    {
      name: 'alarm-resolution-api',
      configureServer(server) {
        loadAlarmServerState();

        server.middlewares.use('/api/alarms/resolutions', (req, res) => {
          if (req.method !== 'GET') {
            sendJson(res, 405, { error: 'Method Not Allowed' });
            return;
          }

          sendJson(res, 200, resolvedAlarmResponse());
        });

        server.middlewares.use('/api/alarms/resolve', (req, res) => {
          if (req.method !== 'POST') {
            sendJson(res, 405, { error: 'Method Not Allowed' });
            return;
          }

          let body = '';
          req.on('data', (chunk: Buffer) => {
            body += chunk.toString();
          });
          req.on('end', () => {
            const requestBody = parseAlarmControlBody(body);
            if (!requestBody) {
              sendJson(res, 400, { error: '请求体 JSON 解析失败' });
              return;
            }

            const { alarmId } = requestBody;
            if (typeof alarmId !== 'string' || !alarmId.trim()) {
              sendJson(res, 400, { error: '缺少 alarmId 参数' });
              return;
            }

            const resolvedAt = new Date().toISOString();
            alarmResolutionStates.set(alarmId, { resolved: true, resolvedAt });
            saveAlarmServerState();

            sendJson(res, 200, {
              success: true,
              alarmId,
              resolved: true,
              resolvedAt
            });
          });
        });

        server.middlewares.use('/api/alarms/reopen', (req, res) => {
          if (req.method !== 'POST') {
            sendJson(res, 405, { error: 'Method Not Allowed' });
            return;
          }

          let body = '';
          req.on('data', (chunk: Buffer) => {
            body += chunk.toString();
          });
          req.on('end', () => {
            const requestBody = parseAlarmControlBody(body);
            if (!requestBody) {
              sendJson(res, 400, { error: '请求体 JSON 解析失败' });
              return;
            }

            const { alarmId } = requestBody;
            if (typeof alarmId !== 'string' || !alarmId.trim()) {
              sendJson(res, 400, { error: '缺少 alarmId 参数' });
              return;
            }

            alarmResolutionStates.set(alarmId, { resolved: false });
            saveAlarmServerState();

            sendJson(res, 200, {
              success: true,
              alarmId,
              resolved: false
            });
          });
        });

        server.middlewares.use('/api/alarms/silences', (req, res) => {
          if (req.method !== 'GET') {
            sendJson(res, 405, { error: 'Method Not Allowed' });
            return;
          }

          sendJson(res, 200, silencedAlarmResponse());
        });

        server.middlewares.use('/api/alarms/silence', (req, res) => {
          if (req.method !== 'POST') {
            sendJson(res, 405, { error: 'Method Not Allowed' });
            return;
          }

          let body = '';
          req.on('data', (chunk: Buffer) => {
            body += chunk.toString();
          });
          req.on('end', () => {
            const requestBody = parseAlarmControlBody(body);
            if (!requestBody) {
              sendJson(res, 400, { error: '请求体 JSON 解析失败' });
              return;
            }

            const { alarmId, durationMinutes } = requestBody;
            if (typeof alarmId !== 'string' || !alarmId.trim()) {
              sendJson(res, 400, { error: '缺少 alarmId 参数' });
              return;
            }

            const silencedAt = new Date().toISOString();
            const expiresAt = alarmSilenceExpiresAt(durationMinutes);
            alarmSilenceStates.set(alarmId, { silenced: true, silencedAt, expiresAt });
            saveAlarmServerState();

            sendJson(res, 200, {
              success: true,
              alarmId,
              silenced: true,
              silencedAt,
              expiresAt
            });
          });
        });

        server.middlewares.use('/api/alarms/unsilence', (req, res) => {
          if (req.method !== 'POST') {
            sendJson(res, 405, { error: 'Method Not Allowed' });
            return;
          }

          let body = '';
          req.on('data', (chunk: Buffer) => {
            body += chunk.toString();
          });
          req.on('end', () => {
            const requestBody = parseAlarmControlBody(body);
            if (!requestBody) {
              sendJson(res, 400, { error: '请求体 JSON 解析失败' });
              return;
            }

            const { alarmId } = requestBody;
            if (typeof alarmId !== 'string' || !alarmId.trim()) {
              sendJson(res, 400, { error: '缺少 alarmId 参数' });
              return;
            }

            alarmSilenceStates.delete(alarmId);
            saveAlarmServerState();

            sendJson(res, 200, {
              success: true,
              alarmId,
              silenced: false
            });
          });
        });
      }
    },
    {
      name: 'real-device-realtime-api',
      configureServer(server) {
        server.middlewares.use('/api/realtime', async (req, res) => {
          if (req.method !== 'GET') {
            sendJson(res, 405, { error: 'Method Not Allowed', source: realDeviceSource });
            return;
          }

          try {
            const [rawPayload, agriculturePayload, smartParkPayload] = await Promise.all([
              fetchJson(realDeviceSource, realDeviceTimeoutMs).catch((err) => {
                console.warn('[Realtime API] 真实传感器同步失败', err);
                return {};
              }),
              withSoftTimeout(fetchAgriculturePayload(), secondaryRealtimeTimeoutMs, {}, '农业业务'),
              withSoftTimeout(fetchSmartParkPayload(), secondaryRealtimeTimeoutMs, {}, '安防业务')
            ]);
            const mergedPayload = mergeRealtimePayloads([adaptRealDevicePayload(rawPayload), agriculturePayload, smartParkPayload]);

            // 将设备开关状态注入到返回数据中，确保前端轮询同步
            if (deviceSwitchStates.size > 0) {
              const baseDevices = (mergedPayload.devices && mergedPayload.devices.length > 0)
                ? mergedPayload.devices
                : mockDevices.map((d) => ({ ...d }));
              mergedPayload.devices = baseDevices.map((device) => {
                const override = deviceSwitchStates.get(device.id);
                return override ? { ...device, ...override } : device;
              });
            }

            // 计算 liveAlarms
            const now = new Date();
            const alarmSensors = mergeSensorsForAlarmState(mergedPayload.sensors);
            const alarmDevices = mergeDevicesForAlarmState(mergedPayload.devices);
            const alarmSecurityEvents = mergedPayload.domainData?.securityEvents ?? [];
            const alarmZones = mergedPayload.zones && (mergedPayload.zones as unknown[]).length > 0
              ? (mergedPayload.zones as import('./src/types').Zone[])
              : mockZones;

            const liveAlarms = buildAlarmsFromLiveState(
              alarmSensors, alarmDevices, alarmSecurityEvents, alarmZones, null, now
            );

            // 稳定时间戳 + 宽限期
            const nowMs = Date.now();
            const currentAlarmIds = new Set(liveAlarms.map((a) => a.id));
            for (const alarm of liveAlarms) {
              if (!alarmFirstSeenAt.has(alarm.id)) alarmFirstSeenAt.set(alarm.id, alarm.occurredAt);
              alarm.occurredAt = alarmFirstSeenAt.get(alarm.id)!;
              alarmLastSnapshot.set(alarm.id, { ...alarm });
              alarmClearedAt.delete(alarm.id);
            }
            for (const [alarmId, clearedTs] of alarmClearedAt) {
              if (nowMs - clearedTs < ALARM_GRACE_PERIOD_MS) {
                const snap = alarmLastSnapshot.get(alarmId);
                if (snap) { liveAlarms.push({ ...snap, handled: true }); currentAlarmIds.add(alarmId); }
              } else { alarmClearedAt.delete(alarmId); alarmLastSnapshot.delete(alarmId); alarmFirstSeenAt.delete(alarmId); }
            }
            for (const alarmId of alarmLastSnapshot.keys()) {
              if (!currentAlarmIds.has(alarmId) && !alarmClearedAt.has(alarmId)) alarmClearedAt.set(alarmId, nowMs);
            }

            // 合并 resolution 状态
            for (const [alarmId] of alarmResolutionStates) {
              if (!currentAlarmIds.has(alarmId) && !alarmClearedAt.has(alarmId)) alarmResolutionStates.delete(alarmId);
            }
            saveAlarmServerState();
            for (const alarm of liveAlarms) {
              if (alarmResolutionStates.get(alarm.id)?.resolved) alarm.handled = true;
            }

            const resolvedAlarms: Record<string, boolean> = {};
            for (const [alarmId, state] of alarmResolutionStates) {
              if (state.resolved) resolvedAlarms[alarmId] = true;
            }

            const silencedAlarms: Record<string, boolean> = {};
            const now2 = Date.now();
            for (const [alarmId, state] of alarmSilenceStates) {
              if (state.silenced && (!state.expiresAt || Date.parse(state.expiresAt) > now2)) {
                silencedAlarms[alarmId] = true;
              }
            }

            sendJson(res, 200, { ...mergedPayload, liveAlarms, resolvedAlarms, silencedAlarms });
          } catch (err) {
            const message = err instanceof Error ? err.message : 'unknown upstream error';
            sendJson(res, 502, { error: message, source: realDeviceSource });
          }
        });
      }
    }
  ],
  server: {
    port: 5173,
    proxy: {
      // 告警广播 WebSocket（YOLO 病虫害在此广播）必须显式代理
      '/api/v1/safety_analysis/ws': {
        target: smartParkSource,
        changeOrigin: true,
        secure: false,
        ws: true
      },
      // 病虫害检测在 HTTP 后端(8089)
      '/api/v1/crop-disease-detection': {
        target: 'http://127.0.0.1:8089',
        changeOrigin: true
      },
      // 摄像头推流在本地 5175
      '/api/v1/camera_infos': {
        target: 'http://127.0.0.1:5175',
        changeOrigin: true,
        ws: true
      },
      // 直通桥接：5175 推 → 8089 内存队列 → 5174 拉
      '/api/v1/bridge': {
        target: 'http://127.0.0.1:8089',
        changeOrigin: true
      },
      '/api/v1': {
        target: smartParkSource,
        changeOrigin: true,
        secure: false,
        ws: true
      }
    }
  }
});
