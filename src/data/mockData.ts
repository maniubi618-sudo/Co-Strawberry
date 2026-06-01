import type {
  Alarm,
  ControlDevice,
  EnvironmentSnapshot,
  GreenhouseInfo,
  LiveDomainData,
  SensorPoint,
  Zone
} from '../types';

export const greenhouseInfo: GreenhouseInfo = {
  id: 'greenhouse-main',
  name: '通用农业大棚 A1',
  builtAt: '2026-01-10',
  area: '3,200 m²',
  structure: '双层膜拱形温室 + 分区管理 + 边缘计算网关',
  rows: 3,
  gateway: 'Edge-GW-A1',
  network: 'WebSocket 预留 / MQTT 预留',
  description: '通用农业大棚数字孪生前端骨架，当前使用模拟数据驱动。'
};

export const currentEnvironment: EnvironmentSnapshot = {
  temperature: 24.6,
  airHumidity: 71,
  soilHumidity: 60,
  light: 36500,
  co2: 680,
  windSpeed: 1.4,
  radiation: 410,
  comfortIndex: 83
};

export const zones: Zone[] = [
  {
    id: 'zone-grow-1',
    name: '种植区 A',
    kind: '种植区',
    position: [-5.2, 0.45, 0.6],
    bounds: { type: 'box', center: [-5.2, 0.4, 0.6], size: [6.2, 1.2, 18] },
    sensorIds: ['sensor-temp-1', 'sensor-air-1', 'sensor-soil-1', 'sensor-co2-1'],
    deviceIds: ['device-irrigation-1', 'device-fan-1']
  },
  {
    id: 'zone-grow-2',
    name: '种植区 B',
    kind: '种植区',
    position: [4.8, 0.45, 0.2],
    bounds: { type: 'box', center: [4.8, 0.4, 0.2], size: [6.2, 1.2, 18] },
    sensorIds: ['sensor-temp-2', 'sensor-air-2', 'sensor-light-1'],
    deviceIds: ['device-dehumidifier-1', 'device-growlight-1']
  },
  {
    id: 'zone-util-1',
    name: '设备间',
    kind: '设备间',
    position: [-8.6, 0.35, 8.2],
    bounds: { type: 'box', center: [-8.6, 0.35, 8.2], size: [2.8, 1.4, 4.2] },
    sensorIds: ['sensor-smoke-1', 'sensor-water-1'],
    deviceIds: []
  }
];

export const sensors: SensorPoint[] = [
  {
    id: 'sensor-temp-1',
    name: '温度传感器 T-01',
    type: 'temperature',
    position: [-5.8, 3.1, 5.2],
    value: 24.9,
    unit: '°C',
    min: 18,
    max: 30,
    status: 'normal',
    zoneId: 'zone-grow-1'
  },
  {
    id: 'sensor-air-1',
    name: '空气湿度传感器 H-01',
    type: 'airHumidity',
    position: [-5.5, 3.2, -7.5],
    value: 72,
    unit: '%RH',
    min: 45,
    max: 85,
    status: 'normal',
    zoneId: 'zone-grow-1'
  },
  {
    id: 'sensor-soil-1',
    name: '土壤湿度传感器 S-01',
    type: 'soilHumidity',
    position: [-2.7, 0.9, 4.8],
    value: 47,
    unit: '%',
    min: 40,
    max: 75,
    status: 'warning',
    zoneId: 'zone-grow-1'
  },
  {
    id: 'sensor-co2-1',
    name: 'CO₂ 传感器 C-01',
    type: 'co2',
    position: [-1.2, 3.6, 8.2],
    value: 680,
    unit: 'ppm',
    min: 450,
    max: 950,
    status: 'normal',
    zoneId: 'zone-grow-1'
  },
  {
    id: 'sensor-temp-2',
    name: '温度传感器 T-02',
    type: 'temperature',
    position: [6.2, 3.1, 5.1],
    value: 25.4,
    unit: '°C',
    min: 18,
    max: 30,
    status: 'normal',
    zoneId: 'zone-grow-2'
  },
  {
    id: 'sensor-air-2',
    name: '空气湿度传感器 H-02',
    type: 'airHumidity',
    position: [5.9, 3.2, -7.4],
    value: 78,
    unit: '%RH',
    min: 45,
    max: 85,
    status: 'warning',
    zoneId: 'zone-grow-2'
  },
  {
    id: 'sensor-light-1',
    name: '光照传感器 L-01',
    type: 'light',
    position: [2.7, 4.2, -3.8],
    value: 36500,
    unit: 'lux',
    min: 8000,
    max: 55000,
    status: 'normal',
    zoneId: 'zone-grow-2'
  },
  {
    id: 'sensor-smoke-1',
    name: '烟雾/可燃气体 SM-01',
    type: 'smoke',
    position: [-8.9, 2.1, 8.3],
    value: 12,
    unit: '%LEL',
    min: 0,
    max: 20,
    status: 'normal',
    zoneId: 'zone-util-1'
  },
  {
    id: 'sensor-water-1',
    name: '蓄水池水位 WL-01',
    type: 'waterLevel',
    position: [-8.2, 0.9, 7.9],
    value: 58,
    unit: 'cm',
    min: 30,
    max: 120,
    status: 'normal',
    zoneId: 'zone-util-1'
  }
];

export const controlDevices: ControlDevice[] = [
  {
    id: 'device-dehumidifier-1',
    name: '除湿器 D-01',
    type: 'dehumidifier',
    position: [7.5, 1.1, -7.8],
    online: true,
    enabled: true,
    mode: 'auto',
    power: 1.8,
    targetValue: 68,
    lowerLimit: 45,
    upperLimit: 85,
    unit: '%RH',
    linkedRule: '空气湿度高于上限，自动开启除湿器。',
    status: 'normal'
  },
  {
    id: 'device-irrigation-1',
    name: '灌溉阀 V-01',
    type: 'irrigationValve',
    position: [-3.2, 0.7, 10.3],
    online: true,
    enabled: true,
    mode: 'auto',
    power: 0.25,
    targetValue: 60,
    lowerLimit: 40,
    upperLimit: 75,
    unit: '%',
    linkedRule: '土壤湿度低于下限，自动开启灌溉阀。',
    status: 'warning'
  },
  {
    id: 'device-growlight-1',
    name: '补光灯 G-01',
    type: 'growLight',
    position: [1.6, 5.2, -2],
    online: true,
    enabled: true,
    mode: 'auto',
    power: 3.6,
    targetValue: 32000,
    lowerLimit: 8000,
    upperLimit: 55000,
    unit: 'lux',
    linkedRule: '光照低于下限，自动开启补光灯。',
    status: 'normal'
  },
  {
    id: 'device-fan-1',
    name: '循环风机 F-01',
    type: 'fan',
    position: [-7.9, 2.3, 2.6],
    online: true,
    enabled: true,
    mode: 'auto',
    power: 1.2,
    targetValue: 26,
    lowerLimit: 18,
    upperLimit: 30,
    unit: '°C',
    linkedRule: '温度高于上限，自动开启风机。',
    status: 'normal'
  }
];

export const alarms: Alarm[] = [
  {
    id: 'alarm-1',
    level: '严重',
    type: '土壤湿度异常',
    target: '种植区 A',
    targetId: 'zone-grow-1',
    targetCategory: 'zone',
    location: '种植区 A 中段',
    currentValue: '47%',
    threshold: '>= 40%',
    occurredAt: '2026-05-27 10:12',
    handled: false,
    position: [-2.7, 1.2, 4.8]
  },
  {
    id: 'alarm-2',
    level: '一般',
    type: '湿度异常',
    target: '空气湿度传感器 H-02',
    targetId: 'sensor-air-2',
    targetCategory: 'sensor',
    location: '种植区 B 北侧',
    currentValue: '78%RH',
    threshold: '<= 85%RH',
    occurredAt: '2026-05-27 10:06',
    handled: false,
    position: [5.9, 3.6, -7.5]
  }
];

export const liveDomainData: LiveDomainData = {
  catalog: [
    {
      id: 'catalog-air',
      domain: 'environment',
      category: '大棚环境数据',
      item: '空气温度、空气湿度',
      output: '数值型：温度℃、相对湿度 % RH'
    },
    {
      id: 'catalog-smoke',
      domain: 'environment',
      category: '大棚环境数据',
      item: '烟雾 / 可燃气体浓度',
      output: '数值型：气体浓度模拟值、超标布尔状态'
    },
    {
      id: 'catalog-light',
      domain: 'environment',
      category: '大棚环境数据',
      item: '光照强度',
      output: '数值型：光照亮度 lx'
    },
    {
      id: 'catalog-soil',
      domain: 'environment',
      category: '大棚环境数据',
      item: '土壤湿度',
      output: '数值型：土壤含水率百分比 / 模拟电平值'
    },
    {
      id: 'catalog-water',
      domain: 'waterDevice',
      category: '水资源 & 设备数据',
      item: '蓄水池水位',
      output: '数值型：水位高度 cm、缺水预警状态'
    },
    {
      id: 'catalog-sound',
      domain: 'waterDevice',
      category: '水资源 & 设备数据',
      item: '设备运行声音',
      output: '模拟音频信号、异常异响识别标签'
    },
    {
      id: 'catalog-device-state',
      domain: 'waterDevice',
      category: '水资源 & 设备数据',
      item: '风扇 / 补光灯设备状态',
      output: '布尔状态：开启 / 关闭、在线 / 离线'
    },
    {
      id: 'catalog-intrusion',
      domain: 'security',
      category: '安防监测数据',
      item: '人员 / 动物闯入',
      output: '布尔告警：闯入检测触发 / 未触发'
    },
    {
      id: 'catalog-loitering',
      domain: 'security',
      category: '安防监测数据',
      item: '人员徘徊行为',
      output: 'AI 识别标签：正常 / 徘徊、区域坐标'
    },
    {
      id: 'catalog-smoke-fire',
      domain: 'security',
      category: '安防监测数据',
      item: '烟火隐患',
      output: 'AI 检测标签：有烟火 / 无烟火、告警截图'
    },
    {
      id: 'catalog-video',
      domain: 'visionCrop',
      category: '视觉 & 作物数据',
      item: '大棚实时视频流',
      output: '视频帧、实时画面、告警片段'
    },
    {
      id: 'catalog-disease',
      domain: 'visionCrop',
      category: '视觉 & 作物数据',
      item: '农作物病害',
      output: '分类标签：病害类型 + 严重等级分级'
    },
    {
      id: 'catalog-weather',
      domain: 'business',
      category: '农业宏观业务数据',
      item: '气象预报数据',
      output: '结构化气象：气温、降水、风力、节气'
    },
    {
      id: 'catalog-ndvi',
      domain: 'business',
      category: '农业宏观业务数据',
      item: '遥感 NDVI 植被数据',
      output: '数值型：植被归一化指数、长势等级'
    },
    {
      id: 'catalog-price',
      domain: 'business',
      category: '农业宏观业务数据',
      item: '农产品市场价格',
      output: '结构化行情：品类、单价、走势曲线'
    },
    {
      id: 'catalog-history',
      domain: 'business',
      category: '农业宏观业务数据',
      item: '大棚历史生产数据',
      output: '时序数据：日 / 周环境记录、生长时序曲线'
    }
  ],
  water: {
    tankLevel: 58,
    tankLevelUnit: 'cm',
    lowWaterWarning: false,
    pumpPressure: 0.34,
    flowRate: 2.8,
    dailyUsage: 12.6
  },
  deviceSounds: [
    {
      id: 'sound-fan-1',
      deviceId: 'device-fan-1',
      deviceName: '循环风机 F-01',
      decibel: 46,
      abnormalLabel: '正常',
      status: 'normal'
    },
    {
      id: 'sound-growlight-1',
      deviceId: 'device-growlight-1',
      deviceName: '补光灯 G-01',
      decibel: 31,
      abnormalLabel: '正常',
      status: 'normal'
    },
    {
      id: 'sound-irrigation-1',
      deviceId: 'device-irrigation-1',
      deviceName: '灌溉阀 V-01',
      decibel: 39,
      abnormalLabel: '振动异常',
      status: 'warning'
    }
  ],
  securityEvents: [
    {
      id: 'security-intrusion-1',
      type: 'intrusion',
      label: '人员 / 动物闯入',
      location: '西侧通道',
      status: 'normal',
      confidence: 0.08,
      coordinate: [18, 42],
      occurredAt: '未触发',
      snapshotLabel: '无异常画面'
    },
    {
      id: 'security-loitering-1',
      type: 'loitering',
      label: '人员徘徊行为',
      location: '北门外侧',
      status: 'warning',
      confidence: 0.72,
      coordinate: [62, 24],
      occurredAt: '2026-05-27 10:18',
      snapshotLabel: '徘徊识别片段 #A-102'
    },
    {
      id: 'security-smokefire-1',
      type: 'smokeFire',
      label: '烟火隐患',
      location: '设备间',
      status: 'normal',
      confidence: 0.13,
      coordinate: [38, 66],
      occurredAt: '未触发',
      snapshotLabel: '无烟火'
    }
  ],
  videoStreams: [
    {
      id: 'video-main-1',
      name: '主通道实时视频',
      location: '棚内主通道',
      status: 'recording',
      fps: 25,
      latencyMs: 86,
      frameLabel: '实时画面'
    },
    {
      id: 'video-crop-1',
      name: '作物冠层监测',
      location: '种植区 B',
      status: 'online',
      fps: 20,
      latencyMs: 112,
      frameLabel: '叶面抽帧'
    }
  ],
  cropDiseases: [],
  weatherForecast: [
    { day: '今天', temperature: [19, 28], rainfall: 0, wind: '东南风 2级', solarTerm: '小满' },
    { day: '明天', temperature: [20, 29], rainfall: 3, wind: '东风 2级' },
    { day: '后天', temperature: [21, 30], rainfall: 8, wind: '南风 3级' }
  ],
  ndvi: {
    value: 0.78,
    grade: '旺盛',
    area: 'A1 棚群',
    updatedAt: '2026-05-27 08:30'
  },
  marketPrices: [
    { date: '05-23', product: '草莓', price: 18.2, trend: 'flat' },
    { date: '05-24', product: '草莓', price: 18.6, trend: 'up' },
    { date: '05-25', product: '草莓', price: 18.4, trend: 'down' },
    { date: '05-26', product: '草莓', price: 19.1, trend: 'up' },
    { date: '05-27', product: '草莓', price: 19.4, trend: 'up' }
  ],
  productionHistory: [
    { date: '05-21', avgTemperature: 24.1, avgHumidity: 70, yieldKg: 126, growthStage: '膨果期' },
    { date: '05-22', avgTemperature: 24.5, avgHumidity: 72, yieldKg: 132, growthStage: '膨果期' },
    { date: '05-23', avgTemperature: 25.0, avgHumidity: 73, yieldKg: 128, growthStage: '采收期' },
    { date: '05-24', avgTemperature: 24.7, avgHumidity: 71, yieldKg: 136, growthStage: '采收期' },
    { date: '05-25', avgTemperature: 24.3, avgHumidity: 69, yieldKg: 141, growthStage: '采收期' },
    { date: '05-26', avgTemperature: 24.8, avgHumidity: 70, yieldKg: 139, growthStage: '采收期' },
    { date: '05-27', avgTemperature: 24.6, avgHumidity: 71, yieldKg: 145, growthStage: '采收期' }
  ]
};
