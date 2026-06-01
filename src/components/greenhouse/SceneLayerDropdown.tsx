import { useEffect, useRef, useState } from 'react';
import { BellRing, ChevronDown, Eye, Gauge, Layers3, Lightbulb, type LucideIcon } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { LayerKey } from '../../types';
import { cx } from '../../utils/format';

const layerOptions: Array<{ key: LayerKey; label: string; icon: LucideIcon }> = [
  { key: 'zones', label: '分区', icon: Layers3 },
  { key: 'sensors', label: '点位', icon: Gauge },
  { key: 'devices', label: '设备', icon: Lightbulb },
  { key: 'alarms', label: '告警', icon: BellRing }
];

const layerPresets: Array<{ label: string; patch: Partial<Record<LayerKey, boolean>> }> = [
  { label: '全景', patch: { zones: true, sensors: true, devices: true, alarms: true } },
  { label: '点位', patch: { zones: true, sensors: true, devices: false, alarms: true } },
  { label: '设备', patch: { zones: true, sensors: false, devices: true, alarms: true } }
];

export function SceneLayerDropdown() {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const layers = useAppStore((state) => state.layers);
  const toggleLayer = useAppStore((state) => state.toggleLayer);
  const setLayers = useAppStore((state) => state.setLayers);
  const activeCount = Object.values(layers).filter(Boolean).length;

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (!panelRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [open]);

  return (
    <div ref={panelRef} className="pointer-events-auto absolute right-4 top-4 z-20 w-[188px]">
      <button
        type="button"
        className="flex h-9 w-full items-center justify-between gap-2 rounded-full border border-[rgba(83,111,136,0.24)] bg-[rgba(255,251,242,0.82)] px-3 text-xs font-semibold text-[var(--primary-color-strong)] shadow-sm backdrop-blur-md transition hover:border-[rgba(83,111,136,0.38)] hover:bg-[rgba(255,251,242,0.94)]"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((value) => !value)}
      >
        <span className="flex min-w-0 items-center gap-2">
          <Eye className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">图层 {activeCount}/{layerOptions.length}</span>
        </span>
        <ChevronDown className={cx('h-3.5 w-3.5 shrink-0 transition', open ? 'rotate-180' : '')} />
      </button>

      {open ? (
        <div className="mt-2 overflow-hidden rounded-lg border border-[rgba(83,111,136,0.22)] bg-[rgba(251,250,247,0.9)] p-2 shadow-panel backdrop-blur-xl">
          <div className="grid grid-cols-3 gap-1.5">
            {layerPresets.map((preset) => (
              <button
                key={preset.label}
                type="button"
                className="rounded-md border border-skytech-400/15 bg-field-900/55 px-2 py-1.5 text-[11px] font-semibold text-[var(--text-color-secondary)] transition hover:border-skytech-400/35 hover:bg-field-800/75"
                onClick={() => setLayers(preset.patch)}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="mt-2 space-y-1.5">
            {layerOptions.map((layer) => {
              const Icon = layer.icon;
              const enabled = layers[layer.key];

              return (
                <button
                  key={layer.key}
                  type="button"
                  className={cx(
                    'flex h-8 w-full items-center justify-between gap-2 rounded-md border px-2 text-left text-xs transition',
                    enabled
                      ? 'border-skytech-400/30 bg-field-800/80 text-[var(--text-color)]'
                      : 'border-skytech-400/15 bg-field-900/45 text-[var(--text-color-muted)]'
                  )}
                  onClick={() => toggleLayer(layer.key)}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Icon className={cx('h-3.5 w-3.5 shrink-0', enabled ? 'text-skytech-400' : 'text-[var(--text-color-muted)]')} />
                    <span className="truncate">{layer.label}</span>
                  </span>
                  <span
                    className={cx(
                      'h-3 w-6 shrink-0 rounded-full border transition',
                      enabled ? 'border-skytech-400/35 bg-skytech-400/45' : 'border-skytech-400/15 bg-slate-700/70'
                    )}
                  />
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
