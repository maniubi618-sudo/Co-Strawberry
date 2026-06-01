import type { DashboardRealtimePayload } from './dashboardAdapter';
import type { CropDiseaseSeverity, LiveDomainData, MarketPricePoint, NdviSnapshot, ProductionHistoryPoint, WeatherForecastPoint } from '../types';

type AgricultureSyncPayload = {
  weather?: Record<string, unknown>;
  crop?: Record<string, unknown>;
  market?: Record<string, unknown>;
};

type MetricItem = {
  label?: unknown;
  value?: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function toNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const numeric = value.replace(/[^\d.-]/g, '');
    if (!numeric) return undefined;
    const parsed = Number(numeric);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function toText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function metricsMap(payload: Record<string, unknown> | undefined): Record<string, unknown> {
  const map: Record<string, unknown> = {};
  const metrics = Array.isArray(payload?.metrics) ? (payload.metrics as MetricItem[]) : [];
  metrics.forEach((item) => {
    const label = toText(item.label);
    if (label) map[label] = item.value;
  });
  return map;
}

function toNdviGrade(value: number, gradeText?: string): NdviSnapshot['grade'] {
  if (gradeText === 'A' || value >= 0.72) return '旺盛';
  if (gradeText === 'C' || value < 0.64) return '偏弱';
  return '正常';
}

function toTrend(current: number, previous?: number): MarketPricePoint['trend'] {
  if (previous === undefined) return 'flat';
  if (current > previous) return 'up';
  if (current < previous) return 'down';
  return 'flat';
}

function adaptWeatherForecast(weather?: Record<string, unknown>): WeatherForecastPoint[] | undefined {
  if (!weather) return undefined;
  const trend = isRecord(weather.trend) ? weather.trend : {};
  const labels = Array.isArray(trend.periods) ? trend.periods.map(String) : [];
  const maxTemperature = Array.isArray(trend.max_temperature) ? trend.max_temperature.map(toNumber) : [];
  const minTemperature = Array.isArray(trend.min_temperature) ? trend.min_temperature.map(toNumber) : [];
  const precipitation = Array.isArray(trend.precipitation) ? trend.precipitation.map(toNumber) : [];
  const wind = toNumber(metricsMap(weather)['风速']);

  const forecast = labels.map((day, index) => {
    const min = minTemperature[index] ?? maxTemperature[index] ?? 0;
    const max = maxTemperature[index] ?? min;
    return {
      day,
      temperature: [Math.round(min), Math.round(max)] as [number, number],
      rainfall: precipitation[index] ?? 0,
      wind: wind === undefined ? '实时风速待更新' : `${wind.toFixed(1)}m/s`
    };
  });

  return forecast.length ? forecast : undefined;
}

function adaptWeatherEnvironment(weather?: Record<string, unknown>): DashboardRealtimePayload['environment'] {
  if (!weather) return undefined;
  const map = metricsMap(weather);
  const temperature = toNumber(map['当前气温']);
  const airHumidity = toNumber(map['湿度']);
  const windSpeed = toNumber(map['风速']);
  const environment: DashboardRealtimePayload['environment'] = {};

  if (temperature !== undefined) environment.temperature = temperature;
  if (airHumidity !== undefined) environment.airHumidity = airHumidity;
  if (windSpeed !== undefined) environment.windSpeed = windSpeed;

  return Object.keys(environment).length ? environment : undefined;
}

function adaptNdvi(crop?: Record<string, unknown>): NdviSnapshot | undefined {
  if (!crop) return undefined;
  const map = metricsMap(crop);
  const ndvi = toNumber(map.NDVI);
  if (ndvi === undefined) return undefined;
  const gradeText = toText(map['长势评级']);
  return {
    value: Number(ndvi.toFixed(2)),
    grade: toNdviGrade(ndvi, gradeText),
    area: toText(crop.province) || '安徽',
    updatedAt: toText(crop.updated_at) || new Date().toLocaleString('zh-CN', { hour12: false })
  };
}

function adaptProductionHistory(crop?: Record<string, unknown>, weather?: Record<string, unknown>): ProductionHistoryPoint[] | undefined {
  if (!crop) return undefined;
  const curve = isRecord(crop.growth_curve) ? crop.growth_curve : {};
  const labels = Array.isArray(curve.labels) ? curve.labels.map(String) : [];
  const currentYear = Array.isArray(curve.current_year) ? curve.current_year.map(toNumber) : [];
  const metricYield = toNumber(metricsMap(crop)['预计亩产']) ?? toNumber(isRecord(crop.estimated_yield) ? crop.estimated_yield.value : undefined);
  const weatherMetrics = metricsMap(weather);
  const avgTemperature = toNumber(weatherMetrics['当前气温']) ?? 24;
  const avgHumidity = toNumber(weatherMetrics['湿度']) ?? 70;
  const growthStage = toText(crop.growth_stage) || '生长期';

  const history = labels.map((label, index) => {
    const ndvi = currentYear[index] ?? currentYear[currentYear.length - 1] ?? 0.65;
    const yieldBase = metricYield ?? 135;
    return {
      date: label,
      avgTemperature,
      avgHumidity,
      yieldKg: Math.round(yieldBase * Math.max(0.65, Math.min(1.18, 0.72 + ndvi * 0.42))),
      growthStage
    };
  });

  return history.length ? history : undefined;
}

function adaptMarketPrices(market?: Record<string, unknown>): MarketPricePoint[] | undefined {
  if (!market) return undefined;
  const trend = isRecord(market.trend) ? market.trend : {};
  const labels = Array.isArray(trend.labels) ? trend.labels.map(String) : [];
  const series = Array.isArray(trend.series) ? trend.series.filter(isRecord) : [];
  const riceSeries = series.find((item) => {
    const name = toText(item.name);
    return name.includes('水稻') || name.includes('稻谷');
  });
  const selectedSeries = riceSeries ?? series[0];
  const values = Array.isArray(selectedSeries?.values) ? selectedSeries.values.map(toNumber) : [];
  const product = riceSeries ? '水稻' : toText(selectedSeries?.name) || toText((Array.isArray(market.ranking) && isRecord(market.ranking[0]) ? market.ranking[0].name : undefined)) || '重点品类';

  const prices = labels.flatMap((date, index) => {
    const price = values[index];
    if (price === undefined) return [];
    return [{
      date,
      product,
      price,
      trend: toTrend(price, values[index - 1])
    }];
  });

  return prices.length ? prices : undefined;
}

function adaptCropDiseases(crop?: Record<string, unknown>): LiveDomainData['cropDiseases'] | undefined {
  if (!crop) return undefined;
  const areas = Array.isArray(crop.anomaly_areas) ? crop.anomaly_areas.filter(isRecord) : [];
  if (!areas.length) return undefined;

  return areas.slice(0, 3).map((area, index) => {
    const severityText = toText(area.severity);
    const severity: CropDiseaseSeverity = severityText.includes('高') ? '中等' : severityText.includes('持续') ? '轻微' : '无';
    const value = toNumber(area.value) ?? 0.7;
    return {
      id: `crop-risk-${index + 1}`,
      crop: toText(crop.crop_name) || '作物',
      zoneId: index === 0 ? 'zone-grow-1' : 'zone-grow-2',
      diseaseType: toText(area.weather_tag) || '长势异常观察',
      severity,
      confidence: Math.max(0.48, Math.min(0.96, value)),
      detectedAt: toText(crop.updated_at) || new Date().toLocaleString('zh-CN', { hour12: false }),
      advice: toText(area.linkage_action) || toText(area.reason) || '建议继续巡查复核。'
    };
  });
}

export function adaptAgriculturePayload(rawPayload: unknown): DashboardRealtimePayload {
  if (!isRecord(rawPayload)) return {};

  const payload = rawPayload as AgricultureSyncPayload;
  const weather = isRecord(payload.weather) ? payload.weather : undefined;
  const crop = isRecord(payload.crop) ? payload.crop : undefined;
  const market = isRecord(payload.market) ? payload.market : undefined;
  const domainData: Partial<LiveDomainData> = {};

  const weatherForecast = adaptWeatherForecast(weather);
  const environment = adaptWeatherEnvironment(weather);
  const ndvi = adaptNdvi(crop);
  const productionHistory = adaptProductionHistory(crop, weather);
  const marketPrices = adaptMarketPrices(market);
  const cropDiseases = adaptCropDiseases(crop);

  if (weatherForecast) domainData.weatherForecast = weatherForecast;
  if (ndvi) domainData.ndvi = ndvi;
  if (productionHistory) domainData.productionHistory = productionHistory;
  if (marketPrices) domainData.marketPrices = marketPrices;
  if (cropDiseases) domainData.cropDiseases = cropDiseases;

  return {
    environment,
    domainData: Object.keys(domainData).length ? domainData : undefined,
    updatedAt: toText(crop?.updated_at) || toText(weather?.updated_at) || toText(market?.updated_at) || undefined
  };
}
