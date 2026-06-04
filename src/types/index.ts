export type Vector3Tuple = [number, number, number];

export type ModuleKey =
  | 'dashboard'
  | 'greenhouse'
  | 'environment'
  | 'devices'
  | 'alarms'
  | 'security'
  | 'vision'
  | 'business';

export type LayerKey =
  | 'zones'
  | 'sensors'
  | 'devices'
  | 'alarms';

export type ObjectCategory =
  | 'greenhouse'
  | 'zone'
  | 'sensor'
  | 'device'
  | 'alarm';

export type SelectedTarget = {
  category: ObjectCategory;
  id: string;
};

export type StatusLevel = 'normal' | 'warning' | 'critical' | 'offline';

export type EnvironmentSnapshot = {
  temperature: number;
  airHumidity: number;
  soilHumidity: number;
  light: number;
  co2: number;
  windSpeed: number;
  radiation: number;
  comfortIndex: number;
};

export type MetricCard = {
  id: string;
  label: string;
  value: number | string;
  unit?: string;
  trend: 'up' | 'down' | 'flat';
  tone: 'green' | 'cyan' | 'amber' | 'red';
};

export type TrendPoint = {
  time: string;
  temperature: number;
  airHumidity: number;
  soilHumidity: number;
  light: number;
  co2: number;
  energy: number;
};

export type MetricBounds = {
  temperature: [number, number];
  airHumidity: [number, number];
  soilHumidity: [number, number];
  light: [number, number];
  co2: [number, number];
};

export type StrawberryRow = {
  // Deprecated: kept only for compatibility during refactor.
  // Remove once all references are migrated to Zone.
  id: string;
  code: string;
  variety: string;
  plantedAt: string;
  growthStage: string;
  plantCount: number;
  position: Vector3Tuple;
  env: Pick<EnvironmentSnapshot, 'temperature' | 'airHumidity' | 'soilHumidity' | 'light' | 'co2'>;
  bounds: MetricBounds;
  abnormal: boolean;
  healthScore: number;
  deviceAdvice: string[];
  aiAdvice: string[];
  trend: TrendPoint[];
};

export type ZoneKind = '种植区' | '育苗区' | '通道' | '设备间' | '其他';

export type ZoneBounds = {
  type: 'box';
  center: Vector3Tuple;
  size: Vector3Tuple;
};

export type Zone = {
  id: string;
  name: string;
  kind?: ZoneKind;
  position: Vector3Tuple;
  bounds?: ZoneBounds;
  sensorIds: string[];
  deviceIds: string[];
};

export type SensorType = string;

export type SensorPoint = {
  id: string;
  name: string;
  type: SensorType;
  position: Vector3Tuple;
  value: number;
  label?: string;
  unit?: string;
  min?: number;
  max?: number;
  status?: StatusLevel;
  ts?: string;
  zoneId?: string;
};

export type DeviceType =
  | 'dehumidifier'
  | 'humidifier'
  | 'irrigationValve'
  | 'growLight'
  | 'fan'
  | 'coolingAc'
  | 'soilHeater';

export type DeviceMode = 'auto' | 'manual';

export type ControlDevice = {
  id: string;
  name: string;
  type: DeviceType;
  position: Vector3Tuple;
  online: boolean;
  enabled: boolean;
  mode: DeviceMode;
  power: number;
  targetValue: number;
  lowerLimit: number;
  upperLimit: number;
  unit: string;
  linkedRule: string;
  status: StatusLevel;
};

export type AlarmLevel = '普通' | '一般' | '严重' | '紧急';

export type AlarmType =
  | '温度异常'
  | '湿度异常'
  | '土壤湿度异常'
  | '光照异常'
  | '设备离线'
  | '火焰告警'
  | '烟雾告警'
  | '人员异常'
  | '其他异常';

export type Alarm = {
  id: string;
  level: AlarmLevel;
  type: AlarmType;
  target: string;
  targetId?: string;
  targetCategory?: ObjectCategory;
  location: string;
  currentValue: string;
  threshold: string;
  occurredAt: string;
  handled: boolean;
  position: Vector3Tuple;
  snapshotDataUrl?: string;
  snapshotUrl?: string;
};

export type GreenhouseInfo = {
  id: string;
  name: string;
  builtAt: string;
  area: string;
  structure: string;
  rows: number;
  gateway: string;
  network: string;
  description: string;
};

export type DataDomainKey = 'environment' | 'waterDevice' | 'security' | 'visionCrop' | 'business';

export type DataCatalogItem = {
  id: string;
  domain: DataDomainKey;
  category: string;
  item: string;
  output: string;
};

export type WaterResourceSnapshot = {
  tankLevel: number;
  tankLevelUnit: string;
  lowWaterWarning: boolean;
  pumpPressure: number;
  flowRate: number;
  dailyUsage: number;
};

export type DeviceSoundStatus = {
  id: string;
  deviceId: string;
  deviceName: string;
  decibel: number;
  abnormalLabel: '正常' | '异响' | '振动异常';
  status: StatusLevel;
};

export type SecurityEventType = 'intrusion' | 'loitering' | 'smokeFire' | 'flame' | 'smoke' | 'person';

export type SecurityEvent = {
  id: string;
  type: SecurityEventType;
  label: string;
  location: string;
  status: StatusLevel;
  confidence: number;
  coordinate?: [number, number];
  occurredAt: string;
  snapshotLabel?: string;
  snapshotDataUrl?: string;
  snapshotUrl?: string;
};

export type VideoStreamStatus = 'online' | 'offline' | 'recording';

export type VideoStream = {
  id: string;
  name: string;
  location: string;
  status: VideoStreamStatus;
  fps: number;
  latencyMs: number;
  frameLabel: string;
  wsUrl?: string;
};

export type CropDiseaseSeverity = '无' | '轻微' | '中等' | '严重';

export type CropDiseaseRecord = {
  id: string;
  crop: string;
  zoneId: string;
  diseaseType: string;
  severity: CropDiseaseSeverity;
  confidence: number;
  detectedAt: string;
  advice: string;
  snapshotDataUrl?: string;
  snapshotUrl?: string;
};

export type WeatherForecastPoint = {
  day: string;
  temperature: [number, number];
  rainfall: number;
  wind: string;
  solarTerm?: string;
};

export type NdviSnapshot = {
  value: number;
  grade: '偏弱' | '正常' | '旺盛';
  area: string;
  updatedAt: string;
};

export type MarketPricePoint = {
  date: string;
  product: string;
  price: number;
  trend: 'up' | 'down' | 'flat';
};

export type ProductionHistoryPoint = {
  date: string;
  avgTemperature: number;
  avgHumidity: number;
  yieldKg: number;
  growthStage: string;
};

export type LiveDomainData = {
  catalog: DataCatalogItem[];
  water: WaterResourceSnapshot;
  deviceSounds: DeviceSoundStatus[];
  securityEvents: SecurityEvent[];
  videoStreams: VideoStream[];
  cropDiseases: CropDiseaseRecord[];
  weatherForecast: WeatherForecastPoint[];
  ndvi: NdviSnapshot;
  marketPrices: MarketPricePoint[];
  productionHistory: ProductionHistoryPoint[];
};
