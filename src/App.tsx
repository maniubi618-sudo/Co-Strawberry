import { useEffect } from 'react';
import { Greenhouse3D } from './components/greenhouse/Greenhouse3D';
import { TopBar } from './components/layout/TopBar';
import { ModuleNavigationBar } from './components/layout/ModuleNavigationBar';
import { MetricStrip } from './components/layout/MetricStrip';
import { ModulePanel } from './components/panels/ModulePanel';
import { RealtimeEngine } from './components/RealtimeEngine';
import { useAppStore } from './store/useAppStore';

function App() {
  const loadAlarmResolutions = useAppStore((state) => state.loadAlarmResolutions);
  const loadAlarmSilences = useAppStore((state) => state.loadAlarmSilences);

  useEffect(() => {
    void loadAlarmResolutions();
    void loadAlarmSilences();
  }, [loadAlarmResolutions, loadAlarmSilences]);

  return (
    <div className="app-shell relative h-screen overflow-hidden bg-grid bg-[length:64px_64px] p-4 text-[var(--text-color)]">
      <RealtimeEngine />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 border-b border-amber-900/5 bg-gradient-to-b from-white/55 to-transparent" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_8%,rgba(83,111,136,0.12),transparent_26%),radial-gradient(circle_at_88%_28%,rgba(197,138,69,0.1),transparent_28%)]" />
      <TopBar />
      <div className="relative z-10 grid h-[calc(100vh-124px)] grid-cols-[88px_minmax(520px,1fr)_332px] gap-3">
        <ModuleNavigationBar />
        <main className="flex min-w-0 flex-col gap-3">
          <section className="glass-panel greenhouse-stage relative min-h-0 flex-1 overflow-hidden">
            <Greenhouse3D />
          </section>
          <MetricStrip />
        </main>
        <aside className="flex min-h-0 flex-col gap-3 overflow-hidden rounded-[20px]">
          <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto pr-1">
            <ModulePanel />
          </div>
        </aside>
      </div>
    </div>
  );
}

export default App;
