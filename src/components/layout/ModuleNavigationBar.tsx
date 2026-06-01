import {
  BellRing,
  Boxes,
  Camera,
  Gauge,
  Home,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  type LucideIcon
} from 'lucide-react';
import type { ModuleKey } from '../../types';
import { useAppStore } from '../../store/useAppStore';
import { cx } from '../../utils/format';

const menu: Array<{
  key: ModuleKey;
  label: string;
  icon: LucideIcon;
  desc: string;
}> = [
  { key: 'dashboard', label: '总览', icon: Home, desc: '全局态势' },
  { key: 'greenhouse', label: '三维总览', icon: Boxes, desc: '数字孪生' },
  { key: 'environment', label: '环境监测', icon: Gauge, desc: '点位数据' },
  { key: 'devices', label: '设备控制', icon: SlidersHorizontal, desc: '联动/手动' },
  { key: 'alarms', label: '告警中心', icon: BellRing, desc: '风险处理' },
  { key: 'security', label: '安防监测', icon: ShieldCheck, desc: '闯入/烟火' },
  { key: 'vision', label: '视觉作物', icon: Camera, desc: '视频/病害' },
  { key: 'business', label: '业务数据', icon: TrendingUp, desc: '气象/行情' }
];

export function ModuleNavigationBar() {
  const activeModule = useAppStore((state) => state.activeModule);
  const setActiveModule = useAppStore((state) => state.setActiveModule);

  return (
    <aside className="glass-panel nav-rail relative z-10 min-h-0 overflow-hidden p-2.5">
      <div className="flex h-full flex-col gap-2">
        <div className="rounded-2xl border border-amber-900/10 bg-white/58 p-2.5 text-center">
          <div className="small-label !text-[9px]">Views</div>
          <div className="mt-1 text-xs font-bold text-[var(--text-color)]">工作流</div>
        </div>
        <nav className="scrollbar-thin flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto">
          {menu.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.key;

            return (
              <button
                key={item.key}
                className={cx(
                  'group flex min-h-[68px] min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border px-1.5 text-center transition',
                  active
                    ? 'border-skytech-400/40 bg-gradient-to-br from-white/90 to-field-800/85 text-[var(--text-color)] shadow-sm'
                    : 'border-amber-900/10 bg-white/52 text-[var(--text-color-secondary)] hover:border-skytech-400/25 hover:bg-white/78 hover:text-[var(--text-color)]'
                )}
                onClick={() => setActiveModule(item.key)}
                title={item.label}
              >
                <span
                  className={cx(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border',
                    active ? 'border-skytech-400/30 bg-leaf-300/20' : 'border-amber-900/10 bg-field-950/35'
                  )}
                >
                  <Icon className={cx('h-3.5 w-3.5', active ? 'text-skytech-400' : 'text-[var(--text-color-muted)] group-hover:text-[var(--text-color-secondary)]')} />
                </span>
                <span className="min-w-0 leading-none">
                  <span className="block w-full whitespace-normal text-[11px] font-semibold leading-[1.12]">{item.label}</span>
                  <span className="mt-0.5 block truncate text-[9px] leading-none text-[var(--text-color-secondary)]">{item.desc}</span>
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}
