import { Radio } from 'lucide-react';
import { getSensorMeta, sensorCatalog } from '../../config/sensorCatalog';
import { useAppStore } from '../../store/useAppStore';
import type { SensorPoint, StatusLevel } from '../../types';
import { cx, statusClass, statusText } from '../../utils/format';

export function EnvironmentMonitorPanel() {
  const sensors = useAppStore((state) => state.liveSensors);
  const zones = useAppStore((state) => state.liveZones);
  const updatedAt = useAppStore((state) => state.liveUpdatedAt);

  const abnormalSensors = sensors.filter((sensor) => sensor.status && sensor.status !== 'normal');
  const coreTypes = sensorCatalog
    .filter((meta) => meta.core)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((meta) => meta.type);

  return (
    <div className="space-y-3">
      <div className="rounded-md border border-skytech-400/20 bg-field-800/75 p-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="small-label">Realtime</div>
            <div className="mt-1 text-sm font-semibold text-[var(--text-color)]">点位数据实时刷新</div>
          </div>
          <div className="flex items-center gap-2 rounded border border-skytech-400/30 bg-field-950/60 px-2 py-1 text-xs text-skytech-400">
            <Radio className="h-3.5 w-3.5" />
            {updatedAt}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {coreTypes.map((type) => (
          <CoreSensorCard key={type} type={type} sensors={sensors} />
        ))}
      </div>

      <section className="space-y-2">
        <div className="flex items-center justify-between text-sm font-semibold text-[var(--text-color)]">
          <span>传感器点位</span>
          <span className={abnormalSensors.length ? 'text-pollen-400' : 'text-skytech-400'}>
            {abnormalSensors.length ? `${abnormalSensors.length} 个预警` : '全部正常'}
          </span>
        </div>
        {sensors
          .slice()
          .sort((a, b) => (a.zoneId ?? '').localeCompare(b.zoneId ?? ''))
          .map((sensor) => (
            <SensorCard key={sensor.id} sensor={sensor} zoneName={zoneName(zones, sensor.zoneId)} />
          ))}
      </section>
    </div>
  );
}

function zoneName(zones: { id: string; name: string }[], zoneId?: string) {
  if (!zoneId) return '';
  return zones.find((z) => z.id === zoneId)?.name ?? '';
}

function aggregateByType(sensors: SensorPoint[], type: string) {
  const group = sensors.filter((sensor) => sensor.type === type);
  const meta = getSensorMeta(type);
  if (!group.length) return { valueText: '--', unit: meta.unit ?? '' };

  const avg = group.reduce((sum, item) => sum + item.value, 0) / group.length;
  const valueText =
    type === 'light' ? `${(avg / 1000).toFixed(1)}k` : type === 'co2' ? `${Math.round(avg)}` : avg.toFixed(1);
  return { valueText, unit: meta.unit ?? group[0].unit ?? '' };
}

function CoreSensorCard({ type, sensors }: { type: string; sensors: SensorPoint[] }) {
  const meta = getSensorMeta(type);
  const agg = aggregateByType(sensors, type);
  const tone = sensors.some((s) => s.type === type && s.status && s.status !== 'normal') ? 'warn' : 'ok';

  return (
    <div
      className={cx(
        'rounded-md border bg-field-900/60 p-3',
        tone === 'warn' ? 'border-pollen-400/35' : 'border-skytech-400/20'
      )}
    >
      <div className="text-[11px] text-[var(--text-color-muted)]">{meta.label}</div>
      <div className="mt-1 flex items-end gap-1">
        <span className="text-xl font-black text-[var(--text-color)]">{agg.valueText}</span>
        <span className="text-[11px] text-[var(--text-color-muted)]">{agg.unit}</span>
      </div>
    </div>
  );
}

function SensorCard({ sensor, zoneName }: { sensor: SensorPoint; zoneName: string }) {
  const meta = getSensorMeta(sensor.type);
  const status: StatusLevel = sensor.status ?? 'normal';

  return (
    <div className="rounded-md border border-skytech-400/15 bg-field-900/60 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-[var(--text-color)]">{sensor.name}</div>
          <div className="mt-1 text-xs text-[var(--text-color-muted)]">
            {meta.label}
            {zoneName ? ` · ${zoneName}` : ''}
            {sensor.min !== undefined && sensor.max !== undefined
              ? ` · ${sensor.min} - ${sensor.max}${sensor.unit ? ` ${sensor.unit}` : ''}`
              : ''}
          </div>
        </div>
        <div className="text-right">
          <div className="text-base font-black text-[var(--text-color)]">
            {sensor.value}
            {sensor.unit ? <span className="ml-1 text-[11px] text-[var(--text-color-muted)]">{sensor.unit}</span> : null}
          </div>
          <span className={cx('mt-1 inline-block rounded border px-2 py-0.5 text-[10px]', statusClass[status])}>
            {statusText[status]}
          </span>
        </div>
      </div>
    </div>
  );
}

