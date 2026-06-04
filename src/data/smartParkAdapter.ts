import type { DashboardRealtimePayload } from './dashboardAdapter';
import type { CropDiseaseRecord, CropDiseaseSeverity, LiveDomainData, SecurityEvent, StatusLevel, VideoStream } from '../types';

type SmartParkPayload = {
  cameraStatus?: unknown;
  recentAlarms?: unknown;
};

type SmartParkAdapterOptions = {
  includeCropDiseases?: boolean;
  maxCropAlarmAgeMinutes?: number;
  minCropAlarmTimestamp?: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function toNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function toText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function unwrapResultData(value: unknown): unknown {
  return isRecord(value) && 'data' in value ? value.data : value;
}

function fieldValue(source: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    if (key in source) return source[key];
  }
  return undefined;
}

function alarmNumber(alarm: Record<string, unknown>, snakeKey: string, camelKey: string): number | undefined {
  return toNumber(fieldValue(alarm, snakeKey, camelKey));
}

function alarmText(alarm: Record<string, unknown>, snakeKey: string, camelKey: string): string {
  return toText(fieldValue(alarm, snakeKey, camelKey));
}

function alarmTextAny(alarm: Record<string, unknown>, ...keys: string[]): string {
  return keys.map((key) => toText(fieldValue(alarm, key))).filter(Boolean).join(' ');
}

function extractAlarmRows(value: unknown): Record<string, unknown>[] {
  const data = unwrapResultData(value);
  if (Array.isArray(data)) return data.filter(isRecord);
  if (!isRecord(data)) return [];

  const rows = fieldValue(data, 'rows', 'list', 'items', 'records');
  return Array.isArray(rows) ? rows.filter(isRecord) : [];
}

function looksLikeAlarmRecord(value: Record<string, unknown>): boolean {
  return [
    'alarm_type',
    'alarmType',
    'alarm_id',
    'alarmId',
    'alarm_name',
    'alarmName',
    'alarm_label',
    'alarmLabel',
    'event_type',
    'eventType',
    'detect_type',
    'detectType',
    'detection_type',
    'detectionType',
    'class_name',
    'className',
    'snapshot_url',
    'snapshotUrl',
    'snapshot_data_url',
    'snapshotDataUrl'
  ].some((key) => key in value);
}

function extractAlarmMessageRecords(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.filter(isRecord);
  if (!isRecord(value)) return [];
  if (looksLikeAlarmRecord(value)) return [value];

  const nestedRows = extractAlarmRows(value);
  if (nestedRows.length) return nestedRows;

  const nested = fieldValue(value, 'data', 'payload', 'alarm', 'event', 'record');
  if (Array.isArray(nested)) return nested.filter(isRecord);
  if (isRecord(nested)) return extractAlarmMessageRecords(nested);
  return [];
}

function securityAlarmText(alarm: Record<string, unknown>): string {
  return alarmTextAny(
    alarm,
    'alarm_name',
    'alarmName',
    'alarm_label',
    'alarmLabel',
    'alarm_type_name',
    'alarmTypeName',
    'event_type',
    'eventType',
    'detect_type',
    'detectType',
    'detection_type',
    'detectionType',
    'class_name',
    'className',
    'class',
    'label',
    'message',
    'description',
    'snapshot_url',
    'snapshotUrl',
    'snapshot_data_url',
    'snapshotDataUrl'
  ).toLowerCase();
}

function textHasAny(value: string, keywords: string[]): boolean {
  return keywords.some((keyword) => value.includes(keyword.toLowerCase()));
}

function hasNegativeDetectionNear(value: string, keywords: string[]): boolean {
  return keywords.some((keyword) => {
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(未检测到|未发现|没有|无)\\s*${escaped}|${escaped}\\s*(检测)?\\s*(未检测到|未发现|没有|无)`).test(value);
  });
}

function hasPositiveDetectionNear(value: string, keywords: string[]): boolean {
  return keywords.some((keyword) => {
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(检测到|发现|存在|有)\\s*${escaped}|${escaped}\\s*(检测)?\\s*(检测到|发现|存在|有)`).test(value);
  });
}

function hasDetectedSecurityType(value: string, keywords: string[], options: { requirePositive?: boolean } = {}): boolean {
  if (!textHasAny(value, keywords)) return false;
  if (hasPositiveDetectionNear(value, keywords)) return true;
  if (hasNegativeDetectionNear(value, keywords)) return false;
  if (options.requirePositive) return false;
  return true;
}

function securityEventTypesFromAlarm(alarm: Record<string, unknown>): SecurityEvent['type'][] {
  const alarmType = alarmNumber(alarm, 'alarm_type', 'alarmType');
  const text = securityAlarmText(alarm);
  const types: SecurityEvent['type'][] = [];

  if (hasDetectedSecurityType(text, ['烟雾', '浓烟', 'smoke', 'smog'], { requirePositive: true })) types.push('smoke');
  if (hasDetectedSecurityType(text, ['火焰', '明火', '火情', 'fire', 'flame'], { requirePositive: true })) types.push('flame');
  if (hasDetectedSecurityType(text, ['人员', '行人', '人体', '人形', '未戴安全帽', '未穿反光衣', '闯入', '入侵', 'person', 'people', 'human', 'pedestrian', 'intrusion'])) {
    types.push('person');
  }

  if (!types.length) {
    if (alarmType === 0 || alarmType === 1) return ['person'];
    return [];
  }

  return Array.from(new Set(types));
}

function securityEventLabel(type: SecurityEvent['type']): string {
  if (type === 'flame') return '火焰检测';
  if (type === 'smoke') return '烟雾监测';
  if (type === 'person') return '人员监测';
  if (type === 'loitering') return '人员徘徊行为';
  if (type === 'smokeFire') return '火焰/烟雾';
  return '区域入侵';
}

function securityEventStatus(type: SecurityEvent['type'], status: number | undefined, alarmType: number | undefined): StatusLevel {
  if (status === 1 || status === 3) return 'normal';
  return type === 'flame' || type === 'smoke' || type === 'smokeFire' || alarmType === 2 ? 'critical' : 'warning';
}

function securityEventConfidence(type: SecurityEvent['type']): number {
  if (type === 'flame' || type === 'smoke' || type === 'smokeFire') return 0.94;
  if (type === 'person') return 0.9;
  return 0.88;
}

function buildVideoStreams(cameraStatus: unknown): VideoStream[] | undefined {
  const data = unwrapResultData(cameraStatus);
  if (!isRecord(data)) return undefined;

  const phones = Array.isArray(data.phones) ? data.phones.filter(isRecord) : [];
  // 没有手机连接时不显示占位数据
  if (!phones.length) return undefined;

  const viewerCount = toNumber(data.viewer_count) ?? 0;
  return phones.map((phone, index) => {
    const meta = isRecord(phone.meta) ? phone.meta : {};
    const width = toNumber(meta.width);
    const height = toNumber(meta.height);
    const uid = toText(phone.uid) || toText(meta.uid) || `phone-${index + 1}`;
    const facing = toText(meta.facing);
    const location = isRecord(meta.location) ? '手机定位已同步' : '智慧大棚视觉通道';

    return {
      id: `smart-park-phone-camera-${uid}`,
      name: `手机摄像头 ${uid.slice(0, 8)}`,
      location,
      status: viewerCount > 0 ? 'recording' : 'online',
      fps: 30,
      latencyMs: 50,
      frameLabel: `${width && height ? `${width}x${height}` : '实时画面'}${facing ? ` / ${facing}` : ''}`,
      wsUrl: `wss://10.136.42.181:8443/api/v1/camera_infos/phone_camera/viewer`
    };
  });
}

function buildSecurityEvents(recentAlarms: unknown): SecurityEvent[] | undefined {
  const alarms = extractAlarmRows(recentAlarms);
  // 排除作物病害(alarm_type=3)，只保留安防告警
  const securityAlarms = alarms.filter(a => alarmNumber(a, 'alarm_type', 'alarmType') !== 3);
  if (!securityAlarms.length) return undefined;

  return securityAlarms.flatMap((alarm, index) => buildSecurityEventsFromAlarm(alarm, index)).slice(0, 8);
}

function buildSecurityEventsFromAlarm(alarm: Record<string, unknown>, index = 0): SecurityEvent[] {
  const alarmType = alarmNumber(alarm, 'alarm_type', 'alarmType');
  const status = alarmNumber(alarm, 'alarm_status', 'alarmStatus');
  const cameraId = alarmNumber(alarm, 'camera_id', 'cameraId');
  const cameraName = alarmText(alarm, 'camera_name', 'cameraName') || `摄像头 ${cameraId ?? 0}`;
  const parkArea = alarmText(alarm, 'park_area', 'parkArea') || '智慧大棚';
  const snapshot = alarmText(alarm, 'snapshot_url', 'snapshotUrl');
  const snapshotDataUrl = alarmText(alarm, 'snapshot_data_url', 'snapshotDataUrl');
  const alarmId = alarmNumber(alarm, 'alarm_id', 'alarmId') ?? `${alarmType ?? 'unknown'}-${Date.now()}`;
  const detail = securityAlarmText(alarm);

  return securityEventTypesFromAlarm(alarm).map((type, typeIndex) => ({
    id: `smart-park-alarm-${alarmId}-${type}`,
    type,
    label: securityEventLabel(type),
    location: `${parkArea} / ${cameraName}`,
    status: securityEventStatus(type, status, alarmType),
    confidence: securityEventConfidence(type),
    coordinate: [28 + index * 12 + typeIndex * 3, 34 + index * 8 + typeIndex * 3],
    occurredAt: alarmText(alarm, 'alarm_time', 'alarmTime') || '视觉告警时间待同步',
    snapshotUrl: snapshot || undefined,
    snapshotDataUrl: snapshotDataUrl || undefined,
    snapshotLabel: snapshot
      ? `${securityEventLabel(type)}截图 ${snapshot.split('/').pop()}`
      : detail
        ? `${securityEventLabel(type)}：${detail.slice(0, 36)}`
        : `${securityEventLabel(type)}自动告警`
  }));
}

function cropDiseaseConfidenceToSeverity(conf: number): CropDiseaseSeverity {
  if (conf >= 0.9) return '严重';
  if (conf >= 0.7) return '中等';
  if (conf > 0) return '轻微';
  return '无';
}

function parseDiseaseName(snapshotUrl: string): string {
  // 文件名格式: 0_20260530_175958_叶斑病_0.97_crop.jpg
  // 新格式: 0_20260530_175958_apple_根腐病_0.97_crop.jpg
  const filename = snapshotUrl.split('/').pop() || '';
  const parts = filename.replace(/\.(jpg|jpeg|png)$/i, '').split('_');
  const payload = stripCropType(parts.slice(3, -1));
  // 提取病害名（偶数索引: 0,2,4...）
  const diseaseNames = Array.from(new Set(payload.filter((_, i) => i % 2 === 0)));
  if (diseaseNames.length > 0) return diseaseNames.join('、');
  return '作物病害';
}

function parseDiseaseConfidence(snapshotUrl: string): number {
  const filename = snapshotUrl.split('/').pop() || '';
  const parts = filename.replace(/\.(jpg|jpeg|png)$/i, '').split('_');
  const payload = stripCropType(parts.slice(3, -1));
  // 提取置信度（奇数索引: 1,3,5...），取第一个
  const confidences = payload.filter((_, i) => i % 2 === 1).map(Number);
  const valid = confidences.filter(c => !isNaN(c) && c > 0 && c <= 1);
  return valid.length > 0 ? valid[0] : 0.88;
}

function cropLabelFromKey(value: string): string | undefined {
  const labels: Record<string, string> = {
    apple: '苹果',
    corn: '玉米',
    cotton: '棉花',
    grape: '葡萄',
    potato: '马铃薯',
    rice: '水稻',
    strawberry: '草莓',
    tomato: '西红柿',
    wheat: '小麦'
  };
  return labels[value.toLowerCase()];
}

function stripCropType(payload: string[]): string[] {
  if (payload.length > 0 && cropLabelFromKey(payload[0])) return payload.slice(1);
  return payload;
}

function parseCropName(snapshotUrl: string, diseaseType: string): string {
  const filename = snapshotUrl.split('/').pop() || '';
  const parts = filename.replace(/\.(jpg|jpeg|png)$/i, '').split('_');
  const cropLabel = cropLabelFromKey(parts[3] ?? '');
  if (cropLabel) return cropLabel;

  if (diseaseType.includes('根腐') || diseaseType.includes('黑星') || diseaseType.includes('Cedar')) return '苹果';
  if (diseaseType.includes('稻') || diseaseType.includes('褐斑') || diseaseType.includes('胡麻')) return '水稻';
  if (diseaseType.includes('早疫') || diseaseType.includes('晚疫') || diseaseType.includes('叶霉') || diseaseType.includes('潜叶蝇') || diseaseType.includes('红蜘蛛') || diseaseType.includes('黄化曲叶')) return '西红柿';
  if (diseaseType.includes('白粉') || diseaseType.includes('灰霉') || diseaseType.includes('炭疽') || diseaseType.includes('角斑') || diseaseType.includes('花枯')) return '草莓';
  if (diseaseType.includes('锈病') || diseaseType.includes('赤霉') || diseaseType.includes('黑穗')) return '小麦';
  if (diseaseType.includes('黑腐') || diseaseType.includes('霜霉') || diseaseType.includes('褐纹')) return '葡萄';
  if (diseaseType.includes('茎蛀虫') || diseaseType.includes('草地贪夜蛾') || diseaseType.includes('条纹')) return '玉米';
  if (diseaseType.includes('枯萎') || diseaseType.includes('黄萎') || diseaseType.includes('曲叶')) return '棉花';
  return '作物';
}

function parseAlarmTime(value: string): number | undefined {
  const normalized = value.includes('T') ? value : value.replace(' ', 'T');
  const timestamp = Date.parse(normalized);
  return Number.isFinite(timestamp) ? timestamp : undefined;
}

function cropDiseaseAdvice(diseaseType: string): string {
  // 草莓病害
  if (diseaseType.includes('白粉')) return '建议喷洒硫磺悬浮剂或嘧菌酯，控制棚内湿度<60%，加强通风透光';
  if (diseaseType.includes('灰霉')) return '建议使用腐霉利/异菌脲烟剂熏蒸，及时摘除病叶病果，降低湿度';
  if (diseaseType.includes('炭疽')) return '建议喷洒咪鲜胺或吡唑醚菌酯，清除病残体，雨后及时排水';
  if (diseaseType.includes('叶斑')) return '建议喷洒苯醚甲环唑或戊唑醇，增施磷钾肥提高植株抗性';
  if (diseaseType.includes('角斑')) return '建议使用氢氧化铜或春雷霉素喷雾，避免叶片积水，合理密植';
  if (diseaseType.includes('花枯')) return '建议喷洒啶酰菌胺或嘧霉胺，控制灌溉量，保持棚内通风';
  // 苹果病害
  if (diseaseType.includes('根腐')) return '建议根部浇灌噁霉灵或甲霜灵，改善排水，增施有机肥改良土壤';
  if (diseaseType.includes('黑星')) return '建议喷洒氟硅唑或腈菌唑，清除落叶，萌芽前喷石硫合剂';
  if (diseaseType.includes('锈病') || diseaseType.includes('Cedar')) return '建议喷洒三唑酮或戊唑醇，铲除周围桧柏等转主寄主';
  // 水稻病害
  if (diseaseType.includes('稻瘟') || diseaseType.includes('叶瘟') || diseaseType.includes('穗颈瘟')) return '建议喷洒三环唑或稻瘟灵，合理施用氮肥，避免过量';
  if (diseaseType.includes('褐斑') || diseaseType.includes('胡麻斑')) return '建议喷洒苯醚甲环唑，增施钾肥，避免缺钾';
  if (diseaseType.includes('枯病') || diseaseType.includes('叶枯')) return '建议喷洒噻菌铜或叶枯唑，合理灌溉，防止深水淹灌';
  // 小麦病害
  if (diseaseType.includes('赤霉')) return '建议喷洒戊唑醇或氰烯菌酯，扬花期重点防治';
  if (diseaseType.includes('锈病') && !diseaseType.includes('Cedar')) return '建议喷洒三唑酮或丙环唑，种植抗病品种';
  if (diseaseType.includes('黑穗')) return '建议使用戊唑醇拌种，轮作倒茬';
  // 马铃薯/番茄病害
  if (diseaseType.includes('早疫')) return '建议喷洒代森锰锌或嘧菌酯，加强通风，增施磷钾肥';
  if (diseaseType.includes('晚疫')) return '建议喷洒霜脲氰或烯酰吗啉，控制湿度，发现中心病株立即拔除';
  if (diseaseType.includes('潜叶蝇')) return '建议喷洒阿维菌素或灭蝇胺，悬挂黄色粘虫板诱杀成虫';
  if (diseaseType.includes('叶霉')) return '建议喷洒氟硅唑或异菌脲，加强通风，合理密植';
  if (diseaseType.includes('花叶病毒') || diseaseType.includes('黄化曲叶')) return '建议拔除病株，防治蚜虫等传毒媒介，使用抗病品种';
  if (diseaseType.includes('红蜘蛛')) return '建议喷洒阿维菌素或哒螨灵，保持田间湿度，保护天敌';
  if (diseaseType.includes('玉米条纹')) return '建议防治灰飞虱传毒，拔除病株，喷洒吡虫啉';
  if (diseaseType.includes('茎蛀虫') || diseaseType.includes('黄茎蛀虫')) return '建议喷洒氯虫苯甲酰胺或甲维盐，清除杂草减少虫源';
  // 棉花病害
  if (diseaseType.includes('枯萎') || diseaseType.includes('黄萎')) return '建议根部浇灌多菌灵或甲基硫菌灵，轮作倒茬3年以上';
  if (diseaseType.includes('曲叶')) return '建议防治烟粉虱传毒，喷洒吡虫啉或噻虫嗪';
  // 葡萄病害
  if (diseaseType.includes('黑腐')) return '建议喷洒代森锰锌或苯醚甲环唑，清除病果病叶';
  if (diseaseType.includes('霜霉')) return '建议喷洒霜脲氰或烯酰吗啉，合理修剪保持通风透光';
  if (diseaseType.includes('褐纹')) return '建议喷洒甲基硫菌灵或多菌灵，加强田间管理';
  // 玉米病害
  if (diseaseType.includes('叶枯') && diseaseType.includes('玉米')) return '建议喷洒苯醚甲环唑，合理密植，增施有机肥';
  // 通用（作物病害、未知类型）
  if (diseaseType === '作物病害') return '建议联系植保专家现场诊断，根据标注图确认病害类型';
  return `检测到[${diseaseType}]，建议使用广谱杀菌剂预防，联系植保专家进一步确认`;
}

function buildCropDiseases(recentAlarms: unknown, maxAgeMinutes: number, minAlarmTimestamp = 0): CropDiseaseRecord[] | undefined {
  const alarms = extractAlarmRows(recentAlarms);
  const minTimestamp = Math.max(minAlarmTimestamp, Date.now() - maxAgeMinutes * 60 * 1000);
  // 只取作物病害(alarm_type=3)
  const diseaseAlarms = alarms.filter((alarm) => {
    if (alarmNumber(alarm, 'alarm_type', 'alarmType') !== 3) return false;
    const alarmTimestamp = parseAlarmTime(alarmText(alarm, 'alarm_time', 'alarmTime'));
    return alarmTimestamp === undefined || alarmTimestamp >= minTimestamp;
  });
  if (!diseaseAlarms.length) return undefined;

  const records = diseaseAlarms.map((alarm, index) => buildCropDiseaseFromAlarm(alarm, index));

  const seen = new Set<string>();
  return records.filter((record) => {
    const key = `${record.crop}-${record.diseaseType}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 5);
}

function buildCropDiseaseFromAlarm(alarm: Record<string, unknown>, index = 0): CropDiseaseRecord {
  const parkArea = alarmText(alarm, 'park_area', 'parkArea') || '智慧大棚';
  const snapshot = alarmText(alarm, 'snapshot_url', 'snapshotUrl');
  const snapshotDataUrl = alarmText(alarm, 'snapshot_data_url', 'snapshotDataUrl');
  const diseaseName = snapshot ? parseDiseaseName(snapshot) : '作物病害';
  const confidence = snapshot ? parseDiseaseConfidence(snapshot) : 0.88;
  const severity = cropDiseaseConfidenceToSeverity(confidence);

  return {
    id: `crop-disease-${alarmNumber(alarm, 'alarm_id', 'alarmId') ?? `${Date.now()}-${index}`}`,
    crop: snapshot ? parseCropName(snapshot, diseaseName) : '作物',
    zoneId: parkArea,
    diseaseType: diseaseName,
    severity,
    confidence,
    detectedAt: alarmText(alarm, 'alarm_time', 'alarmTime') || '检测时间待同步',
    advice: cropDiseaseAdvice(diseaseName),
    snapshotUrl: snapshot || undefined,
    snapshotDataUrl: snapshotDataUrl || undefined
  };
}

export function adaptSmartParkPayload(rawPayload: unknown, options: SmartParkAdapterOptions = {}): DashboardRealtimePayload {
  if (!isRecord(rawPayload)) return {};

  const payload = rawPayload as SmartParkPayload;
  const domainData: Partial<LiveDomainData> = {};
  const videoStreams = buildVideoStreams(payload.cameraStatus);
  const securityEvents = buildSecurityEvents(payload.recentAlarms);
  const cropDiseases = options.includeCropDiseases
    ? buildCropDiseases(payload.recentAlarms, options.maxCropAlarmAgeMinutes ?? 10, options.minCropAlarmTimestamp)
    : undefined;

  if (videoStreams) domainData.videoStreams = videoStreams;
  if (securityEvents) domainData.securityEvents = securityEvents;
  if (cropDiseases) domainData.cropDiseases = cropDiseases;

  return {
    domainData: Object.keys(domainData).length ? domainData : undefined
  };
}

export function adaptSmartParkAlarmMessage(rawPayload: unknown): DashboardRealtimePayload {
  const alarmRecords = extractAlarmMessageRecords(rawPayload);
  if (!alarmRecords.length) return {};

  const cropDiseases = alarmRecords
    .filter((alarm) => alarmNumber(alarm, 'alarm_type', 'alarmType') === 3)
    .map((alarm, index) => buildCropDiseaseFromAlarm(alarm, index));
  const securityEvents = alarmRecords
    .filter((alarm) => alarmNumber(alarm, 'alarm_type', 'alarmType') !== 3)
    .flatMap((alarm, index) => buildSecurityEventsFromAlarm(alarm, index));
  const domainData: Partial<LiveDomainData> = {};
  if (cropDiseases.length) domainData.cropDiseases = cropDiseases;
  if (securityEvents.length) domainData.securityEvents = securityEvents;

  return {
    mergeMode: 'patch',
    domainData,
    updatedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false })
  };
}
