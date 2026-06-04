#!/bin/bash
# 智慧大棚设备控制工具
# 用法: ./greenhouse.sh [fan|light|dehumid|irrig] [on|off|status]

API="http://localhost:5173/api/devices/switch"
REALTIME="http://localhost:5173/api/realtime"

get_device() {
  case "$1" in
    fan)    echo "device-fan-1:循环风机" ;;
    light)  echo "device-growlight-1:补光灯" ;;
    dehumid) echo "device-dehumidifier-1:除湿器" ;;
    irrig)  echo "device-irrigation-1:灌溉阀" ;;
  esac
}

status_all() {
  curl -s "$REALTIME" | python3 -c "
import sys,json
d=json.load(sys.stdin)
devs=d.get('devices',[])
if not devs:
    print('⚠️ 无法获取设备状态')
    sys.exit(1)
for dv in devs:
    s='🟢ON' if dv['enabled'] else '🔴OFF'
    print(f'  {dv[\"name\"]:12s} {s} ({dv[\"mode\"]})')
"
}

control() {
  local id="$1" name="$2" action="$3"
  local enabled="true"
  [ "$action" = "off" ] && enabled="false"

  echo "→ ${name}: ${action}..."
  curl -s -X POST "$API" \
    -H 'Content-Type: application/json' \
    -d "{\"deviceId\":\"$id\",\"enabled\":$enabled}" | python3 -c "
import sys,json
r=json.load(sys.stdin)
if r.get('success'):
    s='🟢已开启' if r['enabled'] else '🔴已关闭'
    print(f'  ✅ {s} ({r[\"mode\"]})')
else:
    print(f'  ❌ 失败: {r.get(\"error\",\"unknown\")}')
"
}

# --- main ---
case "${1:-}" in
  fan|light|dehumid|irrig)
    info="$(get_device $1)"
    id="${info%%:*}"
    name="${info##*:}"
    case "${2:-status}" in
      on)  control "$id" "$name" "on";  echo ""; status_all ;;
      off) control "$id" "$name" "off"; echo ""; status_all ;;
      *)   status_all ;;
    esac
    ;;
  *)
    echo "🌱 智慧大棚设备控制"
    echo "  用法: greenhouse.sh <设备> <操作>"
    echo "  设备: fan(风机) | light(补光灯) | dehumid(除湿器) | irrig(灌溉阀)"
    echo "  操作: on | off | status(默认)"
    echo ""
    status_all
    ;;
esac