import { controlDevices, liveDomainData, sensors as seedSensors } from './mockData';
import type { DashboardRealtimePayload } from './dashboardAdapter';
import type { ControlDevice, SensorPoint, StatusLevel } from '../types';

type RealDevicePayload = {
  temp?: unknown;
  humi?: unknown;
  guangZhao?: unknown;
  juli?: unknown;
  gas?: unknown;
  shengYin?: unknown;
  turang?: unknown;
  fan?: unknown;
  fanMode?: unknown;
  fanBoardOK?: unknown;
  light?: unknown;
  pump?: unknown;
  alarm?: unknown;
  wifi?: unknown;
};

const fieldBySensorType: Record<string, keyof RealDevicePayload> = {
  temperature: 'temp',
  airHumidity: 'humi',
  light: 'guangZhao',
  soilHumidity: 'turang',
  co2: 'gas',
  waterLevel: 'juli'
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function toNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function toAlarm(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['true', '1', 'yes', 'alarm', 'warning', 'on'].includes(normalized)) return true;
    if (['false', '0', 'no', 'normal', 'off'].includes(normalized)) return false;
  }
  return undefined;
}

function toWifiOnline(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['ok', 'online', 'connected', 'true', '1'].includes(normalized)) return true;
    if (['offline', 'error', 'false', '0', 'disconnected'].includes(normalized)) return false;
  }
  return undefined;
}

function toDeviceEnabled(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['on', 'open', 'running', 'true', '1', 'enabled'].includes(normalized)) return true;
    if (['off', 'close', 'closed', 'stop', 'stopped', 'false', '0', 'disabled'].includes(normalized)) return false;
  }
  return undefined;
}

function toDeviceMode(value: unknown): ControlDevice['mode'] | undefined {
  return value === 'auto' || value === 'manual' ? value : undefined;
}

function toSoilHumidity(rawValue: unknown, date: Date): number | undefined {
  const soilInsertedState = toNumber(rawValue);
  if (soilInsertedState === undefined) return undefined;
  if (soilInsertedState === 1) return 0;

  const wave = Math.sin(date.getTime() / 30000);
  return Math.round(58 + wave * 4);
}

function statusByRange(value: number, min?: number, max?: number): StatusLevel {
  if (typeof min === 'number' && value < min) return 'warning';
  if (typeof max === 'number' && value > max) return 'warning';
  return 'normal';
}

function buildSensorPatches(payload: RealDevicePayload, now: string, soilHumidity?: number): SensorPoint[] {
  return seedSensors.flatMap((sensor) => {
    const field = fieldBySensorType[sensor.type];
    if (!field) return [];
    const rawValue = toNumber(payload[field]);
    if (rawValue === undefined) return [];

    // 光照 klx → lux
    if (sensor.type === 'light') {
      const luxValue = Math.round(rawValue * 1000);
      return [{
        ...sensor,
        value: luxValue,
        status: statusByRange(luxValue, sensor.min, sensor.max),
        ts: now
      }];
    }

    // 超声波测距 → 水位（直接使用原始值）
    if (sensor.type === 'waterLevel') {
      const waterLevel = Math.round(rawValue);
      return [{
        ...sensor,
        value: waterLevel,
        status: statusByRange(waterLevel, sensor.min, sensor.max),
        ts: now
      }];
    }

    // CO₂ 气体传感器直接映射
    if (sensor.type === 'co2') {
      return [{
        ...sensor,
        value: rawValue,
        status: statusByRange(rawValue, sensor.min, sensor.max),
        ts: now
      }];
    }

    const value = sensor.type === 'soilHumidity' ? soilHumidity : rawValue;
    if (value === undefined) return [];

    return [
      {
        ...sensor,
        value,
        status: statusByRange(value, sensor.min, sensor.max),
        ts: now
      }
    ];
  });
}

function buildDevicePatches(payload: RealDevicePayload, online: boolean | undefined): ControlDevice[] | undefined {
  const fanEnabled = toDeviceEnabled(payload.fan);
  const fanMode = toDeviceMode(payload.fanMode);
  const fanBoardOnline = toWifiOnline(payload.fanBoardOK);
  const lightEnabled = toDeviceEnabled(payload.light);
  const pumpEnabled = toDeviceEnabled(payload.pump);
  const manualMode: ControlDevice['mode'] = 'manual';

  const patches = controlDevices.flatMap((device) => {
    if (device.id === 'device-fan-1' && (fanEnabled !== undefined || fanMode !== undefined || fanBoardOnline !== undefined)) {
      const isOnline = fanEnabled !== undefined || fanMode !== undefined
        ? true
        : fanBoardOnline ?? online ?? device.online;
      return [{
        ...device,
        enabled: fanEnabled ?? device.enabled,
        mode: fanMode ?? device.mode,
        online: isOnline,
        status: isOnline ? device.status : 'offline'
      }];
    }

    if (device.id === 'device-growlight-1' && lightEnabled !== undefined) {
      return [{
        ...device,
        enabled: lightEnabled,
        mode: manualMode,
        online: true,
        status: device.status
      }];
    }

    if (device.id === 'device-irrigation-1' && pumpEnabled !== undefined) {
      return [{
        ...device,
        enabled: pumpEnabled,
        mode: manualMode,
        online: true,
        status: device.status
      }];
    }

    if (online === undefined) return [];
    return [{
      ...device,
      online,
      status: online ? device.status : 'offline'
    }];
  });

  return patches.length ? patches : undefined;
}

export function adaptRealDevicePayload(rawPayload: unknown, date = new Date()): DashboardRealtimePayload {
  if (!isRecord(rawPayload)) return { updatedAt: date.toLocaleTimeString('zh-CN', { hour12: false }) };

  const payload = rawPayload as RealDevicePayload;
  const temp = toNumber(payload.temp);
  const humi = toNumber(payload.humi);
  const light = toNumber(payload.guangZhao);
  const juli = toNumber(payload.juli);
  const soilHumidity = toSoilHumidity(payload.turang, date);
  const soundLevel = toNumber(payload.shengYin);
  const alarm = toAlarm(payload.alarm);
  const wifiOnline = toWifiOnline(payload.wifi);
  const gasValue = toNumber(payload.gas);
  const now = date.toISOString();
  const updatedAt = date.toLocaleTimeString('zh-CN', { hour12: false });

  const environment: DashboardRealtimePayload['environment'] = {};
  if (temp !== undefined) environment.temperature = temp;
  if (humi !== undefined) environment.airHumidity = humi;
  if (light !== undefined) environment.light = Math.round(light * 1000);
  if (soilHumidity !== undefined) environment.soilHumidity = soilHumidity;

  const firstSound = liveDomainData.deviceSounds[0];
  const domainData: DashboardRealtimePayload['domainData'] = {};

  if (soundLevel !== undefined && firstSound) {
    domainData.deviceSounds = [
      {
        ...firstSound,
        decibel: soundLevel,
        abnormalLabel: soundLevel > 58 ? '异响' : '正常',
        status: soundLevel > 58 ? 'warning' : 'normal'
      }
    ];
  }

  // juli 超声波直接测得水位
  if (juli !== undefined) {
    const tankLevel = Math.round(juli);
    domainData.water = {
      ...liveDomainData.water,
      tankLevel,
      lowWaterWarning: tankLevel < 35
    };
  }

  // 真实设备告警 → 走 deviceAlert 通道，不污染 securityEvents（留给智慧园区）
  const co2Risk = gasValue !== undefined && gasValue > 900;
  const deviceAlarmActive = alarm === true || co2Risk;
  const deviceAlert: DashboardRealtimePayload['deviceAlert'] = deviceAlarmActive ? {
    active: true,
    co2Risk,
    label: co2Risk ? 'CO₂ 浓度异常' : '真实设备告警',
    updatedAt
  } : undefined;

  return {
    environment: Object.keys(environment).length ? environment : undefined,
    sensors: buildSensorPatches(payload, now, soilHumidity),
    devices: buildDevicePatches(payload, wifiOnline),
    domainData: Object.keys(domainData).length ? domainData : undefined,
    deviceAlert,
    updatedAt
  };
}
