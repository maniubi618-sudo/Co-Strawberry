import { CirclePower, Cpu, Droplets, Mic2 } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { ControlDevice } from '../../types';
import { cx, statusClass, statusText } from '../../utils/format';

export function DeviceControlPanel() {
  const devices = useAppStore((state) => state.liveDevices);
  const domainData = useAppStore((state) => state.liveDomainData);
  const toggleDevice = useAppStore((state) => state.toggleDevice);
  const selectTarget = useAppStore((state) => state.selectTarget);
  const onlineRate = devices.length
    ? Math.round((devices.filter((device) => device.online).length / devices.length) * 100)
    : 0;
  const runningCount = devices.filter((device) => device.enabled).length;
  const totalPower = devices.reduce((sum, device) => sum + (device.enabled ? device.power : 0), 0).toFixed(1);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <PanelKpi label="在线率" value={onlineRate} unit="%" />
        <PanelKpi label="运行中" value={runningCount} unit="台" />
        <PanelKpi label="实时功率" value={totalPower} unit="kW" />
      </div>

      <section className="rounded-md border border-skytech-400/15 bg-field-900/60 p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-color)]">
            <Droplets className="h-4 w-4 text-cyanfield-400" />
            水资源与声音状态
          </div>
          <span className={domainData.water.lowWaterWarning ? 'text-xs text-pollen-400' : 'text-xs text-leaf-500'}>
            {domainData.water.lowWaterWarning ? '缺水预警' : '水位正常'}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <PanelKpi label="蓄水池" value={domainData.water.tankLevel} unit={domainData.water.tankLevelUnit} />
          <PanelKpi label="泵压" value={domainData.water.pumpPressure} unit="MPa" />
          <PanelKpi label="流量" value={domainData.water.flowRate} unit="m³/h" />
        </div>
        <div className="mt-2 space-y-1.5">
          {domainData.deviceSounds.map((sound) => (
            <div key={sound.id} className="flex items-center justify-between gap-2 rounded border border-amber-900/10 bg-white/45 px-2.5 py-1.5 text-xs">
              <span className="flex min-w-0 items-center gap-1.5 text-[var(--text-color-secondary)]">
                <Mic2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-color-muted)]" />
                <span className="truncate">{sound.deviceName}</span>
              </span>
              <span className={sound.status === 'normal' ? 'shrink-0 text-leaf-500' : 'shrink-0 text-pollen-400'}>
                {sound.decibel} dB · {sound.abnormalLabel}
              </span>
            </div>
          ))}
        </div>
      </section>

      <div className="space-y-2">
        {devices.map((device) => (
          <DeviceControlCard
            key={device.id}
            device={device}
            onToggle={() => toggleDevice(device.id)}
            onOpenDetail={() => selectTarget({ category: 'device', id: device.id })}
          />
        ))}
      </div>
    </div>
  );
}

function DeviceControlCard({
  device,
  onToggle,
  onOpenDetail
}: {
  device: ControlDevice;
  onToggle: () => void;
  onOpenDetail: () => void;
}) {
  const isLoading = useAppStore((state) => state.deviceToggling[device.id] ?? false);

  return (
    <section className="rounded-md border border-skytech-400/15 bg-field-900/60 p-3">
      <div className="flex items-center justify-between gap-3">
        <button className="min-w-0 text-left" onClick={onOpenDetail}>
          <div className="truncate text-sm font-black text-[var(--text-color)]">{device.name}</div>
          <div className="mt-1 flex items-center gap-2 text-[11px] text-[var(--text-color-muted)]">
            <Cpu className="h-3.5 w-3.5" />
            {device.mode === 'auto' ? '自动模式' : '手动模式'} · {device.power} kW
          </div>
        </button>
        <span className={cx('rounded border px-2 py-0.5 text-[10px]', statusClass[device.status])}>
          {statusText[device.status]}
        </span>
      </div>

      <div className="mt-3">
        <button
          disabled={!device.online || isLoading}
          className={cx(
            'flex w-full items-center justify-center gap-2 rounded px-4 py-2.5 text-sm font-semibold transition-all',
            !device.online
              ? 'cursor-not-allowed border border-skytech-400/10 bg-field-900/40 text-[var(--text-color-muted)]'
              : device.enabled
                ? 'border border-skytech-400/35 bg-skytech-400/20 text-skytech-400 hover:bg-skytech-400/30'
                : 'border border-skytech-400/25 bg-field-800/75 text-[var(--text-color-secondary)] hover:border-skytech-400/45 hover:text-skytech-400'
          )}
          onClick={onToggle}
        >
          <CirclePower className={cx('h-4 w-4', isLoading && 'animate-pulse')} />
          {isLoading ? '切换中...' : device.enabled ? 'ON' : 'OFF'}
        </button>
      </div>
    </section>
  );
}

function PanelKpi({
  label,
  value,
  unit
}: {
  label: string;
  value: number | string;
  unit: string;
}) {
  return (
    <div className="rounded-md border border-skytech-400/20 bg-field-800/75 p-2.5">
      <div className="text-[11px] text-[var(--text-color-muted)]">{label}</div>
      <div className="mt-1 flex items-end gap-1">
        <span className="text-lg font-black text-[var(--text-color)]">{value}</span>
        <span className="text-[10px] text-[var(--text-color-muted)]">{unit}</span>
      </div>
    </div>
  );
}
