import { useEffect } from 'react';
import { useAppStore } from '../store/useAppStore';

export function RealtimeMockEngine() {
  const tickSimulation = useAppStore((state) => state.tickSimulation);

  useEffect(() => {
    tickSimulation();
    const timer = window.setInterval(tickSimulation, 2400);

    return () => window.clearInterval(timer);
  }, [tickSimulation]);

  return null;
}
