import { useEffect, useRef, useState } from 'react';
import {
  Bug,
  Camera,
  CloudSun,
  Droplets,
  Eye,
  Leaf,
  LineChart as LineChartIcon,
  Mic2,
  ShieldAlert,
  ShieldCheck,
  Sprout,
  Square,
  TrendingUp,
  Wifi
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { useAppStore } from '../../store/useAppStore';
import type { CropDiseaseRecord, DataDomainKey, SecurityEvent, StatusLevel } from '../../types';
import { cx, statusClass, statusText } from '../../utils/format';

const domainMeta: Record<DataDomainKey, { label: string; desc: string; tone: string }> = {
  environment: { label: '环境数据', desc: '温湿度 / 光照 / 烟雾 / 土壤', tone: 'text-leaf-500' },
  waterDevice: { label: '水资源设备', desc: '水位 / 声音 / 开关在线', tone: 'text-cyanfield-400' },
  security: { label: '安防监测', desc: '闯入 / 徘徊 / 烟火隐患', tone: 'text-berry-500' },
  visionCrop: { label: '视觉作物', desc: '视频流 / 病害分级', tone: 'text-pollen-400' },
  business: { label: '宏观业务', desc: '气象 / NDVI / 行情 / 生产', tone: 'text-skytech-400' }
};

type AnalysisMode = 'security' | 'crop';

function analysisText(item: Record<string, unknown>, key: 'label' | 'value'): string {
  return String(item[key] ?? '');
}

function isDetected(item: Record<string, unknown>, labelPart: string): boolean {
  const label = analysisText(item, 'label');
  const value = analysisText(item, 'value');
  return label.includes(labelPart)
    && /检测到|发现|存在|有/.test(value)
    && !/未检测到|未发现|无|没有|0\s*(人|辆|个)?/.test(value);
}

function countByUnit(item: Record<string, unknown>, labelPart: string, unit: string): number {
  if (!analysisText(item, 'label').includes(labelPart)) return 0;
  const match = analysisText(item, 'value').match(new RegExp(`(\\d+)\\s*${unit}`));
  return match ? Number(match[1]) : 0;
}

function buildSecurityEventsFromAnalysisResults(
  results: Record<string, unknown>[],
  now: string,
  snapshotDataUrl?: string
): SecurityEvent[] {
  const personCount = Math.max(0, ...results.map((item) => countByUnit(item, '人员', '人')));
  const vehicleCount = Math.max(0, ...results.map((item) => countByUnit(item, '车辆', '辆')));
  const safetyViolation = results.some((item) => isDetected(item, '未戴安全帽') || isDetected(item, '未穿反光衣'));
  const personDetected = personCount > 0 || results.some((item) => isDetected(item, '人员') || isDetected(item, '区域入侵'));
  const vehicleDetected = vehicleCount > 0;
  const flameDetected = results.some((item) => isDetected(item, '火焰') || isDetected(item, '明火'));
  const smokeDetected = results.some((item) => isDetected(item, '烟雾') || isDetected(item, '浓烟'));

  const eventSpecs: Array<Pick<SecurityEvent, 'type' | 'label' | 'status' | 'confidence' | 'snapshotLabel'>> = [];
  if (safetyViolation) {
    const missingHelmet = results.some((item) => isDetected(item, '未戴安全帽'));
    const missingVest = results.some((item) => isDetected(item, '未穿反光衣'));
    eventSpecs.push({
      type: 'person',
      label: missingHelmet && missingVest ? '安全规范违规' : missingHelmet ? '未戴安全帽' : '未穿反光衣',
      status: 'warning',
      confidence: 0.86,
      snapshotLabel: '检测到安全规范违规'
    });
  }
  if (personDetected || vehicleDetected) {
    const target = personCount > 0 && vehicleCount > 0
      ? `${personCount}人/${vehicleCount}辆`
      : personCount > 0
        ? `${personCount}人`
        : vehicleCount > 0
          ? `${vehicleCount}辆`
          : '入侵目标';
    eventSpecs.push({
      type: 'person',
      label: personCount > 0 ? '人员监测' : vehicleCount > 0 ? '车辆闯入' : '人员监测',
      status: 'warning',
      confidence: 0.88,
      snapshotLabel: `检测到${target}`
    });
  }
  if (flameDetected) {
    eventSpecs.push({
      type: 'flame',
      label: '火焰检测',
      status: 'critical',
      confidence: 0.94,
      snapshotLabel: '检测到火焰'
    });
  }
  if (smokeDetected) {
    eventSpecs.push({
      type: 'smoke',
      label: '烟雾监测',
      status: 'critical',
      confidence: 0.94,
      snapshotLabel: '检测到烟雾'
    });
  }

  return eventSpecs.map((event, index) => ({
    id: `auto-sec-${Date.now()}-${index}`,
    location: '手机摄像头',
    coordinate: [50, 50],
    occurredAt: now,
    snapshotDataUrl,
    ...event
  }));
}

function pushCropDetectionsToBridge(records: CropDiseaseRecord[], snapshotDataUrl: string) {
  if (!records.length) return;

  void fetch('/api/v1/bridge/detection', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      detections: records.map((record) => ({
        disease_type: record.diseaseType,
        crop: record.crop,
        confidence: record.confidence,
        severity: record.severity,
        advice: record.advice,
        source: '5174',
        snapshotDataUrl
      }))
    })
  }).catch(() => {
    // bridge 不可用时不影响本地检测展示
  });
}

export function DashboardDataOverview() {
  const domainData = useAppStore((state) => state.liveDomainData);
  const sensors = useAppStore((state) => state.liveSensors);
  const devices = useAppStore((state) => state.liveDevices);
  const securityWarnings = domainData.securityEvents.filter((event) => event.status !== 'normal').length;
  const diseaseWarnings = domainData.cropDiseases.filter((record) => record.severity !== '无').length;
  const latestPrice = domainData.marketPrices[domainData.marketPrices.length - 1];

  const cards = [
    {
      key: 'environment' as DataDomainKey,
      value: sensors.filter((sensor) => sensor.status && sensor.status !== 'normal').length,
      unit: '个预警',
      icon: Sprout
    },
    {
      key: 'waterDevice' as DataDomainKey,
      value: domainData.water.tankLevel,
      unit: domainData.water.tankLevelUnit,
      icon: Droplets
    },
    {
      key: 'security' as DataDomainKey,
      value: securityWarnings,
      unit: '项风险',
      icon: ShieldAlert
    },
    {
      key: 'visionCrop' as DataDomainKey,
      value: diseaseWarnings,
      unit: '项病害',
      icon: Camera
    },
    {
      key: 'business' as DataDomainKey,
      value: latestPrice?.price.toFixed(1) ?? '--',
      unit: '元/kg',
      icon: TrendingUp
    }
  ];

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <div>
          <div className="small-label">CSV Data Framework</div>
          <div className="section-title">五大数据域</div>
        </div>
        <span className="tech-chip">{domainData.catalog.length} 项能力</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {cards.map((card) => {
          const Icon = card.icon;
          const meta = domainMeta[card.key];

          return (
            <div key={card.key} className="rounded-md border border-skytech-400/15 bg-field-900/60 p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-sm font-black text-[var(--text-color)]">{meta.label}</div>
                  <div className="mt-1 text-[11px] leading-4 text-[var(--text-color-muted)]">{meta.desc}</div>
                </div>
                <Icon className={cx('h-4 w-4 shrink-0', meta.tone)} />
              </div>
              <div className="mt-2 flex items-end gap-1">
                <span className="text-xl font-black text-[var(--text-color)]">{card.value}</span>
                <span className="text-[11px] text-[var(--text-color-muted)]">{card.unit}</span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="rounded-md border border-skytech-400/15 bg-field-900/60 p-3">
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--text-color)]">
          <Mic2 className="h-4 w-4 text-skytech-400" />
          设备声音巡检
        </div>
        <div className="space-y-1.5">
          {domainData.deviceSounds.slice(0, 3).map((sound) => (
            <div key={sound.id} className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate text-[var(--text-color-secondary)]">{sound.deviceName}</span>
              <span className={sound.status === 'normal' ? 'text-leaf-500' : 'text-pollen-400'}>
                {sound.decibel} dB · {sound.abnormalLabel}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <MiniDataStat label="运行设备" value={devices.filter((device) => device.enabled).length} unit="台" />
        <MiniDataStat label="NDVI 长势" value={domainData.ndvi.value} unit={domainData.ndvi.grade} />
      </div>
    </section>
  );
}

export function SecurityMonitorPanel() {
  const events = useAppStore((state) => state.liveDomainData.securityEvents);

  return (
    <div className="space-y-3">
      <PhoneCameraWorkbench mode="security" />
      <section className="rounded-md border border-skytech-400/15 bg-field-900/60 p-3">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--text-color)]">
          <Eye className="h-4 w-4 text-skytech-400" />
          摄像头安防告警
        </div>
        <div className="space-y-2">
          {events.length ? (
            events.map((event) => (
              <SecurityEventCard key={event.id} event={event} />
            ))
          ) : (
            <div className="rounded-md border border-dashed border-skytech-400/20 bg-white/35 p-3 text-xs leading-5 text-[var(--text-color-muted)]">
              等待实时安防告警...
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function PhoneCameraWorkbench({ mode }: { mode: AnalysisMode }) {
  const applyRealtime = useAppStore((state) => state.applyRealtime);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const detectTimerRef = useRef<number | null>(null);
  const [localIp, setLocalIp] = useState(() => '127.0.0.1');
  const [viewerState, setViewerState] = useState<'idle' | 'connecting' | 'open' | 'closed'>('idle');
  const [statusText, setStatusText] = useState('等待连接');
  const [detectCount, setDetectCount] = useState(0);

  const isCropMode = mode === 'crop';
  const opened = viewerState === 'open';

  useEffect(() => {
    let stopped = false;
    const detectLocalIp = async () => {
      try {
        const response = await fetch('/api/v1/camera_infos/local_ip', { headers: { Accept: 'application/json' } });
        const result = await response.json();
        const ip = result?.data?.ip;
        if (!stopped && typeof ip === 'string' && ip.trim()) setLocalIp(ip);
      } catch {
        if (!stopped) setLocalIp('127.0.0.1');
      }
    };
    void detectLocalIp();
    return () => { stopped = true; stopViewer(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 连接后自动检测
  useEffect(() => {
    if (!opened) return;
    setDetectCount(0);
    runDetection();

    const interval = isCropMode ? 3000 : 2000;
    detectTimerRef.current = window.setInterval(runDetection, interval);
    return () => {
      if (detectTimerRef.current) { window.clearInterval(detectTimerRef.current); detectTimerRef.current = null; }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, isCropMode]);

  const viewerUrl = `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${localIp}:5175/api/v1/camera_infos/phone_camera/viewer`;

  function clearCanvas() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  function stopViewer() {
    if (detectTimerRef.current) { window.clearInterval(detectTimerRef.current); detectTimerRef.current = null; }
    if (wsRef.current) {
      try { wsRef.current.close(1000); } catch { /* ignore */ }
    }
    wsRef.current = null;
    setViewerState('closed');
    setStatusText('观看端已断开');
    clearCanvas();
  }

  function connectViewer() {
    if (wsRef.current) stopViewer();
    setViewerState('connecting');
    setStatusText('正在连接手机画面...');

    const ws = new WebSocket(viewerUrl);
    wsRef.current = ws;
    ws.onopen = () => {
      setViewerState('open');
      setStatusText('已连接，自动检测中...');
    };
    ws.onclose = () => {
      wsRef.current = null;
      setViewerState('closed');
      setStatusText('连接断开');
      if (detectTimerRef.current) { window.clearInterval(detectTimerRef.current); detectTimerRef.current = null; }
    };
    ws.onerror = () => {
      setViewerState('closed');
      setStatusText('连接失败，请确认手机端已开启推流');
    };
    ws.onmessage = (event) => {
      if (typeof event.data === 'string') {
        try {
          const message = JSON.parse(event.data);
          if (message.type === 'phone_connected') setStatusText('已连接，自动检测中...');
          if (message.type === 'phone_disconnected') { setStatusText('手机端已断开'); clearCanvas(); }
        } catch { /* ignore */ }
        return;
      }
      if (!(event.data instanceof Blob)) return;

      const imageUrl = URL.createObjectURL(event.data);
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current;
        if (!canvas) { URL.revokeObjectURL(imageUrl); return; }
        const ctx = canvas.getContext('2d');
        if (!ctx) { URL.revokeObjectURL(imageUrl); return; }
        const rect = canvas.getBoundingClientRect();
        canvas.width = Math.max(1, Math.floor(rect.width));
        canvas.height = Math.max(1, Math.floor(rect.height));
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const scale = Math.min(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
        const drawWidth = img.naturalWidth * scale;
        const drawHeight = img.naturalHeight * scale;
        ctx.drawImage(img, (canvas.width - drawWidth) / 2, (canvas.height - drawHeight) / 2, drawWidth, drawHeight);
        URL.revokeObjectURL(imageUrl);
      };
      img.onerror = () => URL.revokeObjectURL(imageUrl);
      img.src = imageUrl;
    };
  }

  // 抓取当前帧并送检
  async function runDetection() {
    const canvas = canvasRef.current;
    if (!canvas || canvas.width <= 1 || canvas.height <= 1) return;
    try {
      const frameData = canvas.toDataURL('image/jpeg', 0.7);

      if (isCropMode) {
        const blob = await (await fetch(frameData)).blob();
        const fd = new FormData();
        fd.append('file', blob, 'detect.jpg');
        const res = await fetch('/api/v1/crop-disease-detection/detect?crop_type=strawberry', {
          method: 'POST', body: fd
        }).then(r => r.json());

        if (res.success && Array.isArray(res.predictions) && res.predictions.length) {
          const now = new Date().toLocaleString('zh-CN', { hour12: false });
          const records = res.predictions.filter((p: unknown) => p && typeof p === 'object').slice(0, 5).map((p: Record<string, unknown>, i: number) => {
            const name = String(p.class_name ?? p.class ?? '病害');
            const conf = Math.min(1, Math.max(0, Number(p.confidence) || 0.88));
            return {
              id: `detect-${Date.now()}-${i}`,
              crop: '草莓',
              zoneId: '手机摄像头',
              diseaseType: name,
              severity: (conf >= 0.9 ? '严重' : conf >= 0.7 ? '中等' : '轻微') as '严重' | '中等' | '轻微' | '无',
              confidence: conf,
              detectedAt: now,
              advice: `自动检测到${name}（${Math.round(conf * 100)}%），建议复核。`,
              snapshotDataUrl: frameData
            };
          });
          pushCropDetectionsToBridge(records, frameData);
          applyRealtime({ mergeMode: 'patch', domainData: { cropDiseases: records }, updatedAt: now });
          setDetectCount(c => c + 1);
          setStatusText(`已连接，检测到 ${records.length} 个病害（第${detectCount + 1}次）`);
        }
      } else {
        // 安防分析
        const res = await fetch('/api/v1/camera_infos/analyze_frame', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image: frameData, analysis_mode: '1' })
        }).then(r => r.json());

        const now = new Date().toLocaleString('zh-CN', { hour12: false });
        const resultItems = Array.isArray(res.results)
          ? res.results.filter((r: unknown): r is Record<string, unknown> => Boolean(r) && typeof r === 'object' && !Array.isArray(r))
          : [];
        const securityEvents = buildSecurityEventsFromAnalysisResults(resultItems, now, frameData);

        applyRealtime({
          mergeMode: 'patch',
          domainData: { securityEvents },
          updatedAt: now
        });

        if (securityEvents.length) {
          setDetectCount(c => c + 1);
          setStatusText(`已连接，检测到 ${securityEvents.length} 个安防异常（第${detectCount + 1}次）`);
        }
      }
    } catch {
      // 静默失败，下次重试
    }
  }

  return (
    <section className="rounded-md border border-skytech-400/15 bg-field-900/60 p-3">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-black text-[var(--text-color)]">
            {isCropMode ? <Bug className="h-4 w-4 text-pollen-400" /> : <ShieldCheck className="h-4 w-4 text-skytech-400" />}
            手机摄像头推流
          </div>
          <div className="mt-1 text-[11px] leading-4 text-[var(--text-color-muted)]">
            {isCropMode ? '连接后自动检测病虫害' : '连接后自动检测安防异常'}
          </div>
        </div>
        <span className={cx('shrink-0 rounded border px-2 py-0.5 text-[10px]', opened ? 'border-leaf-400/25 bg-leaf-300/15 text-leaf-500' : 'border-pollen-400/30 bg-pollen-400/10 text-pollen-400')}>
          {opened ? `检测中·${detectCount}` : viewerState === 'connecting' ? '连接中' : '待连接'}
        </span>
      </div>

      <div className="relative h-52 overflow-hidden rounded-[14px] border border-amber-900/10 bg-black">
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
        {!opened && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black">
            <Camera className="h-6 w-6 text-[var(--text-color-muted)]" />
            <div className="text-xs text-[var(--text-color-muted)]">{statusText}</div>
          </div>
        )}
      </div>

      <div className="mt-3">
        <button
          type="button"
          className="bridge-button w-full justify-center"
          onClick={opened || viewerState === 'connecting' ? stopViewer : connectViewer}
        >
          {opened || viewerState === 'connecting' ? <Square className="h-4 w-4" /> : <Wifi className="h-4 w-4" />}
          {opened || viewerState === 'connecting' ? '断开' : '连接手机摄像头'}
        </button>
      </div>

      <div className="mt-2 text-[11px] leading-4 text-[var(--text-color-muted)]">{statusText}</div>
    </section>
  );
}

export function VisionCropPanel() {
  const domainData = useAppStore((state) => state.liveDomainData);

  return (
    <div className="space-y-3">
      <PhoneCameraWorkbench mode="crop" />
      <section className="space-y-2">
        <div className="text-sm font-semibold text-[var(--text-color)]">作物病害识别检测记录</div>
        {domainData.cropDiseases.length ? (
          domainData.cropDiseases.map((record) => (
            <div key={record.id} className="rounded-md border border-skytech-400/15 bg-field-900/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold text-[var(--text-color)]">{record.diseaseType}</div>
                <span className={cx('rounded border px-2 py-0.5 text-[10px]', severityClass(record.severity))}>{record.severity}</span>
              </div>
              <div className="mt-2 text-xs leading-5 text-[var(--text-color-secondary)]">
                {record.crop} · {record.zoneId} · 置信度 {Math.round(record.confidence * 100)}%
              </div>
              <div className="mt-2 rounded border border-amber-900/10 bg-white/45 p-2 text-xs leading-5 text-[var(--text-color-secondary)]">
                {record.advice}
              </div>
            </div>
          ))
        ) : (
          <div className="rounded-md border border-dashed border-skytech-400/20 bg-white/35 p-3 text-xs leading-5 text-[var(--text-color-muted)]">
            等待病害检测数据...（5175 检测到的结果会自动同步）
          </div>
        )}
      </section>
    </div>
  );
}

export function BusinessDataPanel() {
  const domainData = useAppStore((state) => state.liveDomainData);
  const latestPrice = domainData.marketPrices[domainData.marketPrices.length - 1];
  const latestProduction = domainData.productionHistory[domainData.productionHistory.length - 1];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <MiniDataStat label="NDVI" value={domainData.ndvi.value} unit={domainData.ndvi.grade} />
        <MiniDataStat label="水稻行情" value={latestPrice?.price.toFixed(1) ?? '--'} unit="元/kg" />
        <MiniDataStat label="今日产量" value={latestProduction?.yieldKg ?? '--'} unit="kg" />
      </div>
      <section className="rounded-md border border-skytech-400/15 bg-field-900/60 p-3">
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--text-color)]">
          <CloudSun className="h-4 w-4 text-skytech-400" />
          气象预报
        </div>
        <div className="space-y-2">
          {domainData.weatherForecast.map((point) => (
            <div key={point.day} className="flex items-center justify-between rounded border border-amber-900/10 bg-white/45 px-3 py-2 text-xs">
              <span className="font-semibold text-[var(--text-color)]">{point.day}</span>
              <span className="text-[var(--text-color-secondary)]">{point.temperature[0]}–{point.temperature[1]}℃ · 降水 {point.rainfall}mm</span>
              <span className="text-[var(--text-color-muted)]">{point.solarTerm ?? point.wind}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="rounded-md border border-skytech-400/15 bg-field-900/60 p-3">
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--text-color)]">
          <LineChartIcon className="h-4 w-4 text-skytech-400" />
          市场价格走势
        </div>
        <div className="h-36">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={domainData.marketPrices}>
              <XAxis dataKey="date" axisLine={false} tickLine={false} fontSize={10} />
              <YAxis hide domain={['dataMin - 0.5', 'dataMax + 0.5']} />
              <Tooltip formatter={(value) => [`${value} 元/kg`, '价格']} labelFormatter={(label) => `日期 ${label}`} />
              <Line type="monotone" dataKey="price" stroke="#536f88" strokeWidth={2.4} dot={{ r: 2.5 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>
      <section className="rounded-md border border-skytech-400/15 bg-field-900/60 p-3">
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--text-color)]">
          <Leaf className="h-4 w-4 text-leaf-500" />
          历史生产曲线
        </div>
        <div className="h-36">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={domainData.productionHistory}>
              <XAxis dataKey="date" axisLine={false} tickLine={false} fontSize={10} />
              <YAxis hide />
              <Tooltip formatter={(value) => [`${value} kg`, '产量']} />
              <Area type="monotone" dataKey="yieldKg" stroke="#c58a45" fill="#c58a45" fillOpacity={0.16} strokeWidth={2.2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}

function SecurityEventCard({ event }: { event: SecurityEvent }) {
  return (
    <div className="rounded-md border border-skytech-400/15 bg-white/45 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-[var(--text-color)]">{event.label}</div>
          <div className="mt-1 text-[11px] text-[var(--text-color-muted)]">{event.location} · {event.snapshotLabel}</div>
        </div>
        <StatusPill status={event.status} />
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 text-[11px] text-[var(--text-color-secondary)]">
        <span>置信度 {Math.round(event.confidence * 100)}%</span>
        <span>坐标 {event.coordinate ? `${event.coordinate[0]},${event.coordinate[1]}` : '--'}</span>
        <span className="truncate">{event.occurredAt}</span>
      </div>
    </div>
  );
}

function MiniDataStat({
  label,
  value,
  unit,
  tone = 'neutral'
}: {
  label: string;
  value: string | number;
  unit: string;
  tone?: 'neutral' | 'ok' | 'warn';
}) {
  const toneClass =
    tone === 'warn' ? 'border-pollen-400/30 text-pollen-400' : tone === 'ok' ? 'border-leaf-400/25 text-leaf-500' : 'border-skytech-400/15 text-skytech-400';

  return (
    <div className={cx('rounded-md border bg-field-800/75 p-2.5', toneClass)}>
      <div className="text-[11px] text-[var(--text-color-muted)]">{label}</div>
      <div className="mt-1 flex items-end gap-1">
        <span className="text-lg font-black text-[var(--text-color)]">{value}</span>
        <span className="text-[10px] text-[var(--text-color-muted)]">{unit}</span>
      </div>
    </div>
  );
}

function StatusPill({ status }: { status: StatusLevel }) {
  return <span className={cx('shrink-0 rounded border px-2 py-0.5 text-[10px]', statusClass[status])}>{statusText[status]}</span>;
}

function severityClass(severity: string) {
  if (severity === '严重') return 'border-berry-400/35 bg-berry-500/10 text-berry-400';
  if (severity === '中等' || severity === '轻微') return 'border-pollen-400/30 bg-pollen-400/10 text-pollen-400';
  return 'border-leaf-400/25 bg-leaf-300/15 text-leaf-500';
}
