export type SensorMeta = {
  type: string;
  label: string;
  unit?: string;
  color?: string;
  core?: boolean;
  order?: number;
};

export const sensorCatalog: SensorMeta[] = [
  { type: 'temperature', label: '温度', unit: '°C', color: '#b75a4b', core: true, order: 10 },
  { type: 'airHumidity', label: '空气湿度', unit: '%RH', color: '#536f88', core: true, order: 20 },
  { type: 'soilHumidity', label: '土壤湿度', unit: '%', color: '#c58a45', core: true, order: 30 },
  { type: 'light', label: '光照', unit: 'lux', color: '#d9a35a', core: true, order: 40 },
  { type: 'co2', label: 'CO₂', unit: 'ppm', color: '#6f879c', core: true, order: 50 },
  { type: 'smoke', label: '烟雾/可燃气体', unit: '%LEL', color: '#b7c8d6', order: 60 },
  { type: 'waterLevel', label: '水位', unit: 'cm', color: '#7f9ab0', order: 70 }
];

const metaByType = new Map(sensorCatalog.map((meta) => [meta.type, meta]));

export function getSensorMeta(type: string): SensorMeta {
  return (
    metaByType.get(type) ?? {
      type,
      label: type,
      unit: undefined,
      color: '#8ca8c6',
      order: 999
    }
  );
}
