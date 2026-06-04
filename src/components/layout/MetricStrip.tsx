import { ArrowDown, ArrowRight, ArrowUp } from 'lucide-react';
import { alarms } from '../../data/mockData';
import { getSensorMeta, sensorCatalog } from '../../config/sensorCatalog';
import { useAppStore } from '../../store/useAppStore';
import type { MetricCard } from '../../types';
import { cx } from '../../utils/format';

const toneClass: Record<MetricCard['tone'], string> = {
  green: 'border-leaf-400/35 text-leaf-500',
  cyan: 'border-skytech-400/30 text-skytech-400',
  amber: 'border-pollen-400/35 text-pollen-400',
  red: 'border-berry-400/45 text-berry-500'
};

export function MetricStrip() {
  const sensors = useAppStore((state) => state.liveSensors);
  const devices = useAppStore((state) => state.liveDevices);
  const domainData = useAppStore((state) => state.liveDomainData);
  const resolvedAlarms = useAppStore((state) => state.resolvedAlarms);
  const alarmCount = alarms.filter((alarm) => !alarm.handled && !resolvedAlarms[alarm.id]).length;
  const latestPrice = domainData.marketPrices[domainData.marketPrices.length - 1];
  const securityRiskCount = domainData.securityEvents.filter((event) => event.status !== 'normal').length;
  const diseaseRiskCount = domainData.cropDiseases.filter((record) => record.severity !== '无').length;

  const sensorOnlineRate = sensors.length
    ? Number(((sensors.filter((sensor) => sensor.status !== 'offline').length / sensors.length) * 100).toFixed(1))
    : 0;
  const deviceOnlineRate = devices.length
    ? Number(((devices.filter((device) => device.online).length / devices.length) * 100).toFixed(1))
    : 0;

  const coreTypes = sensorCatalog
    .filter((meta) => meta.core)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((meta) => meta.type);

  const coreMetrics: MetricCard[] = coreTypes.map((type) => {
    const meta = getSensorMeta(type);
    const group = sensors.filter((sensor) => sensor.type === type);
    const avg = group.length ? group.reduce((sum, item) => sum + item.value, 0) / group.length : NaN;
    const value =
      Number.isFinite(avg) && type === 'light'
        ? `${(avg / 1000).toFixed(1)}k`
        : Number.isFinite(avg) && type === 'co2'
          ? Math.round(avg)
          : Number.isFinite(avg)
            ? Number(avg.toFixed(1))
            : '--';

    return {
      id: `sensor-${type}`,
      label: meta.label,
      value,
      unit: meta.unit,
      trend: 'flat',
      tone: group.some((s) => s.status && s.status !== 'normal') ? 'amber' : 'cyan'
    };
  });

  const metrics: MetricCard[] = [
    ...coreMetrics,
    {
      id: 'alarmCount',
      label: '活跃告警',
      value: alarmCount,
      unit: '条',
      trend: 'flat',
      tone: alarmCount ? 'red' : 'green'
    },
    {
      id: 'sensorOnlineRate',
      label: '点位在线率',
      value: sensorOnlineRate,
      unit: '%',
      trend: 'flat',
      tone: sensorOnlineRate >= 95 ? 'green' : 'amber'
    },
    {
      id: 'deviceOnlineRate',
      label: '设备在线率',
      value: deviceOnlineRate,
      unit: '%',
      trend: 'flat',
      tone: deviceOnlineRate >= 95 ? 'green' : 'amber'
    },
    {
      id: 'waterLevel',
      label: '蓄水池水位',
      value: domainData.water.tankLevel,
      unit: domainData.water.tankLevelUnit,
      trend: domainData.water.lowWaterWarning ? 'down' : 'flat',
      tone: domainData.water.lowWaterWarning ? 'amber' : 'cyan'
    },
    {
      id: 'securityRisk',
      label: '安防风险',
      value: securityRiskCount,
      unit: '项',
      trend: securityRiskCount ? 'up' : 'flat',
      tone: securityRiskCount ? 'red' : 'green'
    },
    {
      id: 'cropDisease',
      label: '病害疑似',
      value: diseaseRiskCount,
      unit: '项',
      trend: diseaseRiskCount ? 'up' : 'flat',
      tone: diseaseRiskCount ? 'amber' : 'green'
    },
    {
      id: 'ndvi',
      label: 'NDVI 长势',
      value: domainData.ndvi.value,
      unit: domainData.ndvi.grade,
      trend: 'flat',
      tone: 'green'
    },
    {
      id: 'marketPrice',
      label: '水稻行情',
      value: latestPrice?.price.toFixed(1) ?? '--',
      unit: '元/kg',
      trend: latestPrice?.trend ?? 'flat',
      tone: latestPrice?.trend === 'down' ? 'amber' : 'green'
    }
  ];

  return (
    <section className="glass-panel h-[106px] p-2">
      <div className="mb-1.5 flex items-center justify-between">
        <div>
          <div className="small-label">Live Climate</div>
          <div className="section-title">温室关键指标</div>
        </div>
        <span className="text-xs text-[var(--text-color-muted)]">CSV 数据域 mock / 可接入真实流</span>
      </div>
      <div className="scrollbar-thin grid grid-flow-col auto-cols-[86px] grid-rows-1 gap-1.5 overflow-x-auto pb-1">
        {metrics.map((metric) => (
          <MetricItem key={metric.id} metric={metric} />
        ))}
      </div>
    </section>
  );
}

function MetricItem({ metric }: { metric: MetricCard }) {
  const TrendIcon = metric.trend === 'up' ? ArrowUp : metric.trend === 'down' ? ArrowDown : ArrowRight;

  return (
    <div className={cx('h-[52px] min-w-0 rounded-2xl border bg-white/58 px-2 py-1.5 shadow-sm', toneClass[metric.tone])}>
      <div className="flex items-center justify-between gap-1 text-[10px] leading-none text-[var(--text-color-muted)]">
        <span className="truncate">{metric.label}</span>
        <TrendIcon className="h-2.5 w-2.5 shrink-0" />
      </div>
      <div className="mt-1 flex items-end gap-0.5 leading-none">
        <span className="text-[15px] font-black leading-none text-[var(--text-color)]">{metric.value}</span>
        {metric.unit ? <span className="text-[10px] leading-none text-[var(--text-color-muted)]">{metric.unit}</span> : null}
      </div>
    </div>
  );
}
