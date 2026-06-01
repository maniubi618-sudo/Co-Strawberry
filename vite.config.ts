import type { ServerResponse } from 'node:http';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { adaptAgriculturePayload } from './src/data/agricultureAdapter';
import { adaptRealDevicePayload } from './src/data/realDeviceAdapter';
import { adaptSmartParkPayload } from './src/data/smartParkAdapter';
import { controlDevices as mockDevices } from './src/data/mockData';
import type { DashboardRealtimePayload } from './src/data/dashboardAdapter';
import type { ControlDevice } from './src/types';

const realDeviceSource = process.env.REALTIME_SOURCE_URL ?? 'http://10.33.37.11/json';
const realDeviceTimeoutMs = Number(process.env.REALTIME_SOURCE_TIMEOUT_MS ?? 8000);
const agricultureSource = process.env.AGRICULTURE_SYNC_URL ?? 'http://127.0.0.1:8001/system/api/realtime/strawberry-sync/';
const agricultureProvince = process.env.AGRICULTURE_SYNC_PROVINCE ?? '海南';
const agricultureTimeoutMs = Number(process.env.AGRICULTURE_SYNC_TIMEOUT_MS ?? 6000);
// 手机摄像头连接在 HTTPS 后端(8443)；HTTP 后端(8089)的 phone_camera_manager 是独立实例
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'; // 自签名证书
const smartParkSource = process.env.SMART_PARK_SOURCE_URL ?? 'https://127.0.0.1:8443';
const smartParkTimeoutMs = Number(process.env.SMART_PARK_TIMEOUT_MS ?? 8000);
const smartParkCropAlarmMaxAgeMinutes = Number(process.env.SMART_PARK_CROP_ALARM_MAX_AGE_MINUTES ?? 30);
const smartParkCropAlarmMinTimestamp = Number(process.env.SMART_PARK_CROP_ALARM_MIN_TIMESTAMP ?? 0);

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

// 后端内存中的设备开关状态（重启丢失，后续可接入数据库）
const deviceSwitchStates = new Map<string, { enabled: boolean; mode: string; switchedAt: string }>();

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

function agricultureUrl(modules: string): string {
  const url = new URL(agricultureSource);
  url.searchParams.set('province', agricultureProvince);
  url.searchParams.set('modules', modules);
  return url.toString();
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

  // 只从 8443 拉取安防告警 + 摄像头状态；作物病害由 bridge 直推
  const [cameraStatus, recentAlarms] = await Promise.all([
    fetchJson(`${baseUrl}/api/v1/camera_infos/phone_camera/status`, smartParkTimeoutMs).catch((err) => {
      console.warn('[Realtime API] 手机摄像头状态同步失败', err);
      return undefined;
    }),
    fetchJson(`${baseUrl}/api/v1/alarms/recent_unresolved?limit=10&since_hours=1`, smartParkTimeoutMs).catch((err) => {
      console.warn('[Realtime API] 安防告警(8443)同步失败', err);
      return undefined;
    })
  ]);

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
          req.on('end', () => {
            try {
              const { deviceId, enabled } = JSON.parse(body);
              if (!deviceId || typeof enabled !== 'boolean') {
                sendJson(res, 400, { error: '缺少 deviceId 或 enabled 参数' });
                return;
              }

              // 持久化设备开关状态
              const switchedAt = new Date().toISOString();
              deviceSwitchStates.set(deviceId, { enabled, mode: 'manual', switchedAt });

              // 模拟控制实际设备 —— 后续接入真实硬件时，替换此处的控制逻辑
              const ts = new Date().toLocaleTimeString('zh-CN', { hour12: false });
              // eslint-disable-next-line no-console
              console.log(`[Device API] ${ts}  设备 ${deviceId} → ${enabled ? '开启' : '关闭'}`);

              sendJson(res, 200, {
                success: true,
                deviceId,
                enabled,
                mode: 'manual',
                switchedAt
              });
            } catch {
              sendJson(res, 400, { error: '请求体 JSON 解析失败' });
            }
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
              fetchAgriculturePayload(),
              fetchSmartParkPayload()
            ]);
            const mergedPayload = mergeRealtimePayloads([adaptRealDevicePayload(rawPayload), agriculturePayload, smartParkPayload]);

            // 将设备开关状态注入到返回数据中，确保前端轮询同步
            if (deviceSwitchStates.size > 0) {
              const baseDevices: ControlDevice[] = (mergedPayload.devices && mergedPayload.devices.length > 0)
                ? mergedPayload.devices
                : mockDevices.map((d) => ({ ...d }));
              mergedPayload.devices = baseDevices.map((device) => {
                const override = deviceSwitchStates.get(device.id);
                return override ? { ...device, enabled: override.enabled, mode: override.mode } : device;
              });
            }

            sendJson(res, 200, mergedPayload);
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
