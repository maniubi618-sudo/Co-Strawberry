import { BellRing, Boxes, Gauge, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { alarms } from '../../data/mockData';
import { getSensorMeta, sensorCatalog } from '../../config/sensorCatalog';
import { useAppStore } from '../../store/useAppStore';
import type { ModuleKey, SensorPoint } from '../../types';
import { AlarmCenterPanel } from './AlarmCenterPanel';
import { DeviceControlPanel } from './DeviceControlPanel';
import { BusinessDataPanel, DashboardDataOverview, SecurityMonitorPanel, VisionCropPanel } from './DomainPanels';
import { EnvironmentMonitorPanel } from './EnvironmentMonitorPanel';

const titleMap: Record<ModuleKey, string> = {
  dashboard: '全棚总览',
  greenhouse: '三维总览',
  environment: '环境监测',
  devices: '设备控制',
  alarms: '告警中心',
  security: '安防监测',
  vision: '视觉作物',
  business: '业务数据'
};

export function ModulePanel() {
  const activeModule = useAppStore((state) => state.activeModule);

  return (
    <section className="glass-panel p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <div className="small-label">Current Workbench Module</div>
          <h2 className="mt-1 text-base font-black text-[var(--text-color)]">{titleMap[activeModule]}</h2>
        </div>
        <span className="tech-chip shrink-0">通用大棚</span>
      </div>
      <div className="space-y-3">
        {activeModule === 'dashboard' ? <DashboardModule /> : null}
        {activeModule === 'greenhouse' ? <GreenhouseModule /> : null}
        {activeModule === 'environment' ? <EnvironmentMonitorPanel /> : null}
        {activeModule === 'devices' ? <DeviceControlPanel /> : null}
        {activeModule === 'alarms' ? <AlarmCenterPanel /> : null}
        {activeModule === 'security' ? <SecurityMonitorPanel /> : null}
        {activeModule === 'vision' ? <VisionCropPanel /> : null}
        {activeModule === 'business' ? <BusinessDataPanel /> : null}
      </div>
    </section>
  );
}

function GreenhouseModule() {
  const updatedAt = useAppStore((state) => state.liveUpdatedAt);
  const zones = useAppStore((state) => state.liveZones);
  const sensors = useAppStore((state) => state.liveSensors);
  const devices = useAppStore((state) => state.liveDevices);
  const layers = useAppStore((state) => state.layers);
  const activeLayerCount = Object.values(layers).filter(Boolean).length;

  return (
    <div className="space-y-3">
      <div className="rounded-md border border-skytech-400/20 bg-field-800/75 p-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="small-label">Realtime Scene</div>
            <div className="mt-1 text-sm font-semibold text-[var(--text-color)]">三维温室运行态</div>
          </div>
          <div className="rounded border border-skytech-400/30 bg-field-950/60 px-2 py-1 text-xs text-skytech-400">{updatedAt}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <MiniStat label="分区数量" value={zones.length} unit="个" />
        <MiniStat label="点位数量" value={sensors.length} unit="个" />
        <MiniStat label="设备数量" value={devices.length} unit="台" />
        <MiniStat label="可见图层" value={activeLayerCount} unit="层" />
      </div>
    </div>
  );
}

function DashboardModule() {
  const setActiveModule = useAppStore((state) => state.setActiveModule);
  const updatedAt = useAppStore((state) => state.liveUpdatedAt);
  const zones = useAppStore((state) => state.liveZones);
  const sensors = useAppStore((state) => state.liveSensors);
  const devices = useAppStore((state) => state.liveDevices);
  const resolvedAlarms = useAppStore((state) => state.resolvedAlarms);

  const activeAlarmCount = alarms.filter((item) => !item.handled && !resolvedAlarms[item.id]).length;
  const warningSensorCount = sensors.filter((item) => item.status && item.status !== 'normal').length;
  const deviceOnlineRate = devices.length
    ? Math.round((devices.filter((item) => item.online).length / devices.length) * 100)
    : 0;
  const sensorOnlineRate = sensors.length
    ? Math.round((sensors.filter((item) => item.status !== 'offline').length / sensors.length) * 100)
    : 0;

  const coreSensors = sensorCatalog
    .filter((meta) => meta.core)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((meta) => aggregateByType(sensors, meta.type));

  return (
    <div className="space-y-3">
      <div className="rounded-md border border-skytech-400/20 bg-field-800/75 p-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="small-label">Realtime Status</div>
            <div className="mt-1 text-sm font-semibold text-[var(--text-color)]">模拟实时数据（可切换 WS）</div>
          </div>
          <div className="rounded border border-skytech-400/30 bg-field-950/60 px-2 py-1 text-xs text-skytech-400">{updatedAt}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <MiniStat label="分区数量" value={zones.length} unit="个" />
        <MiniStat label="活跃告警" value={activeAlarmCount} unit="条" tone={activeAlarmCount ? 'warn' : 'ok'} />
        <MiniStat label="点位预警" value={warningSensorCount} unit="个" tone={warningSensorCount ? 'warn' : 'ok'} />
        <MiniStat label="点位在线率" value={sensorOnlineRate} unit="%" />
        <MiniStat label="设备在线率" value={deviceOnlineRate} unit="%" />
        <MiniStat label="设备数量" value={devices.length} unit="台" />
      </div>

      <DashboardDataOverview />

      <div className="rounded-md border border-skytech-400/15 bg-field-900/60 p-3">
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--text-color)]">
          <Gauge className="h-4 w-4 text-skytech-400" />
          核心点位
        </div>
        <div className="grid grid-cols-2 gap-2">
          {coreSensors.map((item) => (
            <div key={item.type} className="rounded border border-skytech-400/15 bg-field-950/40 p-2.5">
              <div className="text-[11px] text-[var(--text-color-muted)]">{getSensorMeta(item.type).label}</div>
              <div className="mt-1 flex items-end gap-1">
                <span className="text-lg font-black text-[var(--text-color)]">{item.valueText}</span>
                <span className="text-[11px] text-[var(--text-color-muted)]">{item.unit}</span>
              </div>
              <div className="mt-1 text-[10px] text-[var(--text-color-muted)]">{item.subText}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <QuickAction icon={Boxes} title="三维总览" text="图层/对象定位" onClick={() => setActiveModule('greenhouse')} />
        <QuickAction icon={SlidersHorizontal} title="设备控制" text="自动/手动切换" onClick={() => setActiveModule('devices')} />
        <QuickAction icon={BellRing} title="告警中心" text="处理与追踪" onClick={() => setActiveModule('alarms')} />
      </div>
    </div>
  );
}

function aggregateByType(sensors: SensorPoint[], type: string) {
  const group = sensors.filter((item) => item.type === type);
  const meta = getSensorMeta(type);
  const unit = meta.unit ?? group[0]?.unit ?? '';
  if (!group.length) {
    return { type, unit, valueText: '--', subText: '暂无数据' };
  }
  const avg = group.reduce((sum, item) => sum + item.value, 0) / group.length;
  const valueText = type === 'light' ? `${(avg / 1000).toFixed(1)}k` : type === 'co2' ? `${Math.round(avg)}` : avg.toFixed(1);
  const subText = group.length > 1 ? `共 ${group.length} 个点位` : group[0].name;
  return { type, unit, valueText, subText };
}

function MiniStat({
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
  const border =
    tone === 'warn' ? 'border-pollen-400/35' : tone === 'ok' ? 'border-skytech-400/25' : 'border-skytech-400/15';

  return (
    <div className={`rounded-md border ${border} bg-field-900/60 p-2.5`}>
      <div className="text-[11px] text-[var(--text-color-muted)]">{label}</div>
      <div className="mt-1 flex items-end gap-1">
        <span className="text-lg font-black text-[var(--text-color)]">{value}</span>
        <span className="text-[11px] text-[var(--text-color-muted)]">{unit}</span>
      </div>
    </div>
  );
}

function QuickAction({
  icon: Icon,
  title,
  text,
  onClick
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  onClick: () => void;
}) {
  return (
    <button
      className="rounded-md border border-skytech-400/15 bg-field-900/60 p-3 text-left transition hover:border-skytech-400/35 hover:bg-field-800/75"
      onClick={onClick}
    >
      <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-color)]">
        <Icon className="h-4 w-4 text-skytech-400" />
        {title}
      </div>
      <div className="mt-1 text-xs text-[var(--text-color-muted)]">{text}</div>
    </button>
  );
}
