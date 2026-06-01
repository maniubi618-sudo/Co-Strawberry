/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_REALTIME_MODE?: 'mock' | 'ws' | 'rest';
  readonly VITE_REALTIME_WS_URL?: string;
  readonly VITE_REALTIME_REST_URL?: string;
  readonly VITE_REALTIME_REST_INTERVAL?: string;
}
