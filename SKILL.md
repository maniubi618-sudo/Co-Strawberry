# Strawberry Greenhouse Device Control

Control circulation fans, grow lights, dehumidifiers, and irrigation valves in the strawberry greenhouse digital twin platform.

## How it works

The platform exposes a REST API at `http://localhost:5173/api/devices/switch`. The Vite dev server stores device state overrides and injects them into `/api/realtime` responses, which the frontend polls every 6 seconds.

## Device IDs

| Device | ID | 
|--------|-----|
| 循环风机 (Circulation Fan) | `device-fan-1` |
| 补光灯 (Grow Light) | `device-growlight-1` |
| 除湿器 (Dehumidifier) | `device-dehumidifier-1` |
| 灌溉阀 (Irrigation Valve) | `device-irrigation-1` |

## Control API

**Turn device on/off:**
```bash
curl -s -X POST http://localhost:5173/api/devices/switch \
  -H 'Content-Type: application/json' \
  -d '{"deviceId":"<device-id>","enabled":true|false}'
```

**Check all device status:**
```bash
curl -s http://localhost:5173/api/realtime | python3 -c "
import sys,json; d=json.load(sys.stdin)
for dv in d.get('devices',[]):
    print(f'{dv[\"name\"]}: {\"ON\" if dv[\"enabled\"] else \"OFF\"} ({dv[\"mode\"]})')
"
```

## User commands → actions

When the user says things like:
- "关闭风机" / "打开风机" → toggle `device-fan-1`
- "关灯" / "开灯" / "关闭补光灯" → toggle `device-growlight-1`
- "查看设备状态" → fetch and display all device statuses

Always call the API, then show a status summary. The frontend syncs within 6 seconds via REST polling.