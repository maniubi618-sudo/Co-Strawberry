import { Activity, ArrowLeftRight, CloudSun, Droplets, RadioTower, ShieldCheck, Sprout, type LucideIcon } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';

const AGRICULTURE_DASHBOARD_URL = 'http://127.0.0.1:8001/system/index/';
const PARK_SAFETY_DASHBOARD_URL = 'https://localhost:5175/dashboard?entry=clawpro';

function transitionToDashboard(targetUrl: string) {
  document.body.classList.add('is-page-leaving');
  window.setTimeout(() => {
    window.location.href = targetUrl;
  }, 420);
}

export function TopBar() {
  const temperature = useAppStore((state) => state.liveEnvironment.temperature);
  const domainData = useAppStore((state) => state.liveDomainData);
  const updatedAt = useAppStore((state) => state.liveUpdatedAt);
  const activeSecurityCount = domainData.securityEvents.filter((event) => event.status !== 'normal').length;

  return (
    <header className="glass-panel top-command-bar relative z-10 mb-4 flex min-h-[72px] items-center justify-between gap-4 px-5 py-2">
      <div className="flex min-w-0 flex-1 items-center gap-3 overflow-hidden">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-skytech-400/25 bg-white/70 text-[var(--text-color-secondary)] shadow-sm">
          <Sprout className="h-5 w-5 text-leaf-500" />
        </div>
        <div className="min-w-0">
          <div className="small-label">Greenhouse Data Command</div>
          <h1 className="mt-1 truncate text-[18px] font-bold leading-tight tracking-normal text-[var(--text-color)] xl:text-[20px]">
            农智ClawPro-智慧大棚监测
          </h1>
          <div className="mt-0.5 truncate text-xs text-[var(--text-color-secondary)]">环境 · 水资源 · 安防 · 作物视觉 · 农业业务</div>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2 text-xs">
        <button type="button" className="bridge-button" onClick={() => transitionToDashboard(AGRICULTURE_DASHBOARD_URL)}>
          <ArrowLeftRight className="h-4 w-4 text-[var(--text-color-secondary)]" />
          返回农业大屏
        </button>
        <button type="button" className="bridge-button" onClick={() => transitionToDashboard(PARK_SAFETY_DASHBOARD_URL)}>
          <ShieldCheck className="h-4 w-4 text-[var(--text-color-secondary)]" />
          作物监测
        </button>
        <TopBadge icon={CloudSun} label="气候" value={`${temperature}°C`} />
        <TopBadge icon={Droplets} label="水位" value={`${domainData.water.tankLevel}${domainData.water.tankLevelUnit}`} />
        <TopBadge className="hidden 2xl:flex" icon={Activity} label="安防" value={activeSecurityCount ? `${activeSecurityCount} 项` : '正常'} tone={activeSecurityCount ? 'warn' : 'ok'} />
        <TopBadge className="hidden 2xl:flex" icon={RadioTower} label="链路" value="LoRa / 5G" />
        <TopBadge className="hidden 2xl:flex" icon={ShieldCheck} label="更新" value={updatedAt} />
      </div>
    </header>
  );
}

type TopBadgeProps = {
  icon: LucideIcon;
  label: string;
  value: string;
  tone?: 'ok' | 'warn';
  className?: string;
};

function TopBadge({ icon: Icon, label, value, tone = 'ok', className = '' }: TopBadgeProps) {
  return (
    <div className={`flex min-w-[86px] items-center gap-2 rounded-2xl border border-skytech-400/15 bg-white/58 px-2.5 py-2 shadow-sm ${className}`}>
      <Icon className={tone === 'warn' ? 'h-4 w-4 text-pollen-400' : 'h-4 w-4 text-[var(--text-color-secondary)]'} />
      <div>
        <div className="text-[10px] text-[var(--text-color-muted)]">{label}</div>
        <div className="font-semibold text-[var(--text-color)]">{value}</div>
      </div>
    </div>
  );
}
