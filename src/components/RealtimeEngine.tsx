import { useEffect, useRef, useState } from 'react';
import { adaptSmartParkAlarmMessage } from '../data/smartParkAdapter';
import { useAppStore } from '../store/useAppStore';

type RealtimeMode = 'mock' | 'ws' | 'rest';

function getMode(): RealtimeMode {
  // 直接使用 REST 模式，从 /api/realtime 拉取真实数据
  return 'rest';
}

function getWsUrl(): string | null {
  const raw = String(import.meta.env.VITE_REALTIME_WS_URL ?? '').trim();
  return raw.length > 0 ? raw : null;
}

function getRestUrl(): string {
  const raw = String(import.meta.env.VITE_REALTIME_REST_URL ?? '/api/realtime').trim();
  return raw.length > 0 ? raw : '/api/realtime';
}

function getRestInterval(): number {
  const value = Number(import.meta.env.VITE_REALTIME_REST_INTERVAL ?? 2000);
  return Number.isFinite(value) && value >= 1000 ? value : 2000;
}

function getSmartParkAlarmWsUrl(): string | null {
  const raw = String(import.meta.env.VITE_SMART_PARK_ALARM_WS_URL ?? '').trim();
  if (raw.toLowerCase() === 'off') return null;
  if (raw.length > 0) return raw;
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = window.location.hostname || '127.0.0.1';
  return `${protocol}//${host}:5175/api/v1/safety_analysis/ws`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** 尝试获取 Smart Park 后端的认证 token */
async function fetchAuthToken(): Promise<string | null> {
  // park-safety-frontend(5175) 使用 token 这个 key；优先复用同一会话，确保 WS 广播订阅一致。
  const sharedToken = localStorage.getItem('token');
  if (sharedToken) {
    localStorage.setItem('park_safety_token', sharedToken);
    return sharedToken;
  }

  // 先检查 localStorage 是否已有 token
  const cached = localStorage.getItem('park_safety_token');
  if (cached) return cached;

  const username = import.meta.env.VITE_SMART_PARK_USERNAME || 'admin';
  const password = import.meta.env.VITE_SMART_PARK_PASSWORD || 'admin123';

  try {
    // eslint-disable-next-line no-console
    console.log('[RealtimeEngine] 🔑 尝试登录 Smart Park...');
    const formData = new URLSearchParams();
    formData.append('username', username);
    formData.append('password', password);

    const response = await fetch('/api/v1/signinorup/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData.toString()
    });

    if (response.ok) {
      const data = await response.json();
      const token = data?.access_token || data?.data?.access_token;
      if (token) {
        localStorage.setItem('park_safety_token', token);
        localStorage.setItem('token', token);
        // eslint-disable-next-line no-console
        console.log('[RealtimeEngine] ✅ 登录成功，token:', token.slice(0, 20) + '...');
        return token;
      }
    }
    // eslint-disable-next-line no-console
    console.warn('[RealtimeEngine] 登录失败 (HTTP ' + response.status + ')，尝试 bridge token');
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('[RealtimeEngine] 登录请求失败，尝试 bridge token:', err);
  }

  // 回退：使用 bridge token（与 park-safety-frontend 一致）
  const bridgeToken = 'clawpro-local-bridge';
  localStorage.setItem('park_safety_token', bridgeToken);
  localStorage.setItem('token', bridgeToken);
  // eslint-disable-next-line no-console
  console.log('[RealtimeEngine] 🔑 使用 bridge token:', bridgeToken);
  return bridgeToken;
}

export function RealtimeEngine() {
  const modeRef = useRef<RealtimeMode>(getMode());
  const tickSimulation = useAppStore((state) => state.tickSimulation);
  const applyRealtime = useAppStore((state) => state.applyRealtime);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const alarmWsRef = useRef<WebSocket | null>(null);
  const alarmReconnectTimerRef = useRef<number | null>(null);
  const [wsToken, setWsToken] = useState<string | null>(null);

  // 先获取 token
  useEffect(() => {
    let stopped = false;
    fetchAuthToken().then((token) => {
      if (!stopped && token) setWsToken(token);
    });
    return () => { stopped = true; };
  }, []);

  // ========== 告警 / 病虫害 WebSocket（统一连接，带 token） ==========
  useEffect(() => {
    if (!wsToken) return;

    const baseUrl = getSmartParkAlarmWsUrl();
    if (!baseUrl) {
      // eslint-disable-next-line no-console
      console.warn('[RealtimeEngine] 告警/病虫害 WS 已跳过（URL 为空）');
      return;
    }

    const url = `${baseUrl}?token=${encodeURIComponent(wsToken)}`;
    let stopped = false;

    const connect = () => {
      if (stopped) return;
      // eslint-disable-next-line no-console
      console.log('[RealtimeEngine] 🔌 正在连接告警/病虫害 WS:', url.replace(wsToken, '***'));
      const ws = new WebSocket(url);
      alarmWsRef.current = ws;

      ws.onopen = () => {
        // eslint-disable-next-line no-console
        console.log('[RealtimeEngine] ✅ 告警/病虫害 WS 已连接，等待后端广播...');
      };

      ws.onmessage = (event) => {
        try {
          const rawText = String(event.data);
          // eslint-disable-next-line no-console
          console.log('[RealtimeEngine] 📩 收到消息:', rawText.slice(0, 300));

          const data = JSON.parse(rawText);
          if (!isRecord(data)) {
            // eslint-disable-next-line no-console
            console.log('[RealtimeEngine] ⏭️ 跳过非对象消息');
            return;
          }

          const payload = adaptSmartParkAlarmMessage(data);

          if (payload.domainData?.cropDiseases) {
            // eslint-disable-next-line no-console
            console.log('[RealtimeEngine] 🌱 病虫害! → 推入 store');
            applyRealtime(payload);
          } else if (payload.domainData?.securityEvents) {
            // eslint-disable-next-line no-console
            console.log('[RealtimeEngine] 🛡️ 安防告警 → 推入 store');
            applyRealtime(payload);
          } else {
            // eslint-disable-next-line no-console
            console.log('[RealtimeEngine] ❓ 未识别消息格式, keys:', Object.keys(data), 'alarm_type:', data.alarm_type);
          }
        } catch (err) {
          // eslint-disable-next-line no-console
          console.warn('[RealtimeEngine] ❌ 消息解析失败', err);
        }
      };

      ws.onclose = () => {
        alarmWsRef.current = null;
        if (stopped) return;
        // eslint-disable-next-line no-console
        console.log('[RealtimeEngine] 🔄 WS 断开，1.2s 后重连...');
        alarmReconnectTimerRef.current = window.setTimeout(connect, 1200);
      };

      ws.onerror = () => {
        try { ws.close(); } catch { /* ignore */ }
      };
    };

    connect();

    return () => {
      stopped = true;
      if (alarmReconnectTimerRef.current) {
        window.clearTimeout(alarmReconnectTimerRef.current);
      }
      if (alarmWsRef.current) {
        try { alarmWsRef.current.close(); } catch { /* ignore */ }
      }
      alarmWsRef.current = null;
    };
  }, [applyRealtime, wsToken]);

  useEffect(() => {
    const mode = modeRef.current;

    if (mode === 'mock') {
      tickSimulation();
      const timer = window.setInterval(tickSimulation, 2400);
      return () => window.clearInterval(timer);
    }

    if (mode === 'rest') {
      let stopped = false;
      let timer: number | null = null;
      let inFlight: AbortController | null = null;
      const url = getRestUrl();
      const interval = getRestInterval();

      const poll = async () => {
        if (stopped || inFlight) return;
        inFlight = new AbortController();
        try {
          const response = await fetch(url, {
            signal: inFlight.signal,
            headers: { Accept: 'application/json' }
          });
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }
          const data = await response.json();
          if (data && typeof data === 'object') {
            applyRealtime(data);
          }
        } catch (err) {
          if (!stopped) {
            // eslint-disable-next-line no-console
            console.warn('[RealtimeEngine] REST 实时数据拉取失败', err);
          }
        } finally {
          inFlight = null;
        }
      };

      void poll();
      timer = window.setInterval(() => void poll(), interval);

      return () => {
        stopped = true;
        if (timer) window.clearInterval(timer);
        if (inFlight) inFlight.abort();
      };
    }

    const url = getWsUrl();
    if (!url) {
      // 没有后端时，不要让页面挂掉；保持静态初始数据
      // eslint-disable-next-line no-console
      console.warn('[RealtimeEngine] VITE_REALTIME_WS_URL 未配置，已跳过 WS 订阅。');
      return;
    }

    let stopped = false;

    const connect = () => {
      if (stopped) return;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(String(event.data));
          if (data && typeof data === 'object') {
            applyRealtime(data);
          }
        } catch (err) {
          // eslint-disable-next-line no-console
          console.warn('[RealtimeEngine] WS 消息解析失败', err);
        }
      };

      ws.onclose = () => {
        wsRef.current = null;
        if (stopped) return;
        reconnectTimerRef.current = window.setTimeout(connect, 1200);
      };

      ws.onerror = () => {
        try {
          ws.close();
        } catch {
          // ignore
        }
      };
    };

    connect();

    return () => {
      stopped = true;
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
      }
      wsRef.current = null;
    };
  }, [applyRealtime, tickSimulation]);

  // ========== 桥接轮询：5175 直推检测结果，每秒拉取 ==========
  useEffect(() => {
    let stopped = false;
    let timer: number | null = null;

    const pollBridge = async () => {
      if (stopped) return;
      try {
        const res = await fetch('/api/v1/bridge/detection/latest', {
          headers: { Accept: 'application/json' }
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data.items && data.items.length > 0) {
          const now = new Date().toLocaleTimeString('zh-CN', { hour12: false });
          // 反转顺序：最新的在上面
          const reversed = [...data.items].reverse();
          applyRealtime({
            mergeMode: 'patch',
            domainData: { cropDiseases: reversed },
            updatedAt: now
          });
        }
      } catch { /* ignore */ }
    };

    void pollBridge();
    timer = window.setInterval(pollBridge, 1000);

    return () => {
      stopped = true;
      if (timer) window.clearInterval(timer);
    };
  }, [applyRealtime]);

  return null;
}
