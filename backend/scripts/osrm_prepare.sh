#!/usr/bin/env bash
# Свой OSRM для маршрута «В NOMAD» (этап 18, #26): данные OSM → граф для профиля car → osrm-routed.
# Архивы и граф — в backend/osrm_data/ (в git не попадают). Подробно: docs/stage-18/OSRM.md.
#
#   scripts/osrm_prepare.sh almaty        # Казахстан с Geofabrik → вырезка Алматы и окрестностей (osmium) → граф
#   scripts/osrm_prepare.sh kazakhstan    # весь Казахстан
#   scripts/osrm_prepare.sh test-monaco   # тест без Geofabrik: monaco.osm.pbf из репозитория OSRM (данные OSM 2016)
#
# Требуется: Linux x86-64, Node.js 20+, npm, osmium-tool (almaty), libtbb12 (apt install libtbb12 libtbbmalloc2).
# Запуск сервера (выводится в конце): osrm-routed --algorithm ch --verbosity WARNING -i 127.0.0.1 -p 5000 <граф>
# --verbosity WARNING: osrm-routed не пишет в журнал строки запросов с координатами (на INFO пишет).
set -euo pipefail
REGION=${1:?регион: almaty | kazakhstan | test-monaco}
OSRM_VERSION=${OSRM_VERSION:-26.4.0}
# Границы покрытия Алматы: город, Каскелен, Талгар, аэропорт, Медеу/Шымбулак, Боралдай (запад, юг, восток, север)
ALMATY_BBOX=${ALMATY_BBOX:-76.55,43.00,77.30,43.55}
cd "$(dirname "$0")/.."
OUT=${OUT:-osrm_data}
mkdir -p "$OUT/tool" "$OUT/src" "$OUT/$REGION"
OUT=$(cd "$OUT" && pwd)

# 1) инструмент: официальный npm-пакет OSRM (готовые бинарные файлы osrm-extract/contract/routed)
BIN="$OUT/tool/node_modules/@project-osrm/osrm/lib/binding_napi_v8"
if [ ! -x "$BIN/osrm-extract" ] || ! "$BIN/osrm-routed" --version | grep -q "v$OSRM_VERSION"; then
  (cd "$OUT/tool" && { [ -f package.json ] || npm init -y >/dev/null; } && npm install --no-audit --no-fund "@project-osrm/osrm@$OSRM_VERSION")
fi
PROFILE="$OUT/tool/node_modules/@project-osrm/osrm/profiles/car.lua"
"$BIN/osrm-routed" --version

# 2) данные OSM
geofabrik_kz() {
  local f="$OUT/src/kazakhstan-latest.osm.pbf"
  curl -fL --retry 3 -o "$f" https://download.geofabrik.de/asia/kazakhstan-latest.osm.pbf
  curl -fsL -o "$f.md5" https://download.geofabrik.de/asia/kazakhstan-latest.osm.pbf.md5
  (cd "$OUT/src" && md5sum -c kazakhstan-latest.osm.pbf.md5)
  echo "$f"
}
case "$REGION" in
  kazakhstan) SRC=$(geofabrik_kz | tail -1); cp "$SRC" "$OUT/$REGION/$REGION.osm.pbf"; SOURCE="Geofabrik asia/kazakhstan-latest.osm.pbf" ;;
  almaty)
    SRC=$(geofabrik_kz | tail -1)
    osmium extract --overwrite -b "$ALMATY_BBOX" --strategy complete_ways "$SRC" -o "$OUT/$REGION/$REGION.osm.pbf"
    SOURCE="Geofabrik asia/kazakhstan-latest.osm.pbf, вырезка bbox $ALMATY_BBOX (osmium, complete_ways)" ;;
  test-monaco)
    rm -rf "$OUT/src/osrm-backend"
    git clone -q --depth 1 --branch "v$OSRM_VERSION" --filter=blob:none --sparse https://github.com/Project-OSRM/osrm-backend "$OUT/src/osrm-backend"
    (cd "$OUT/src/osrm-backend" && git sparse-checkout set --no-cone /test/data/monaco.osm.pbf)
    cp "$OUT/src/osrm-backend/test/data/monaco.osm.pbf" "$OUT/$REGION/$REGION.osm.pbf"
    SOURCE="Project-OSRM/osrm-backend v$OSRM_VERSION test/data/monaco.osm.pbf (выгрузка OSM 2016, ODbL)" ;;
  *) echo "неизвестный регион: $REGION" >&2; exit 2 ;;
esac
PBF="$OUT/$REGION/$REGION.osm.pbf"

# 3) граф: extract (профиль car) + contract (CH)
t0=$(date +%s)
"$BIN/osrm-extract" -p "$PROFILE" "$PBF" > "$OUT/$REGION/extract.log" 2>&1
t1=$(date +%s)
"$BIN/osrm-contract" "$OUT/$REGION/$REGION.osrm" > "$OUT/$REGION/contract.log" 2>&1
t2=$(date +%s)

# 4) паспорт графа (для отчётов и обновлений)
python3 - "$OUT/$REGION" "$REGION" "$OSRM_VERSION" "$SOURCE" "$((t1-t0))" "$((t2-t1))" <<'PY'
import hashlib, json, os, re, subprocess, sys
d, region, ver, source, te, tc = sys.argv[1:]
pbf = os.path.join(d, f'{region}.osm.pbf')
info = subprocess.run(['osmium', 'fileinfo', '-g', 'header.option.timestamp', pbf], capture_output=True, text=True).stdout.strip() if subprocess.run(['which', 'osmium'], capture_output=True).returncode == 0 else ''
peak = lambda log: max([int(x) for x in re.findall(r'RAM: peak bytes used: (\d+)', open(os.path.join(d, log)).read())] or [0])
graph = sum(os.path.getsize(os.path.join(d, f)) for f in os.listdir(d) if '.osrm' in f)
meta = {'region': region, 'osrm': ver, 'profile': 'car', 'algorithm': 'ch', 'source': source,
        'osm_timestamp': info or None, 'pbf_bytes': os.path.getsize(pbf),
        'pbf_md5': hashlib.md5(open(pbf, 'rb').read()).hexdigest(), 'graph_bytes': graph,
        'extract_s': int(te), 'contract_s': int(tc), 'extract_peak_ram': peak('extract.log'), 'contract_peak_ram': peak('contract.log'),
        'license': 'ODbL 1.0', 'attribution': 'Маршрут: OSRM · данные © участники OpenStreetMap'}
open(os.path.join(d, 'region.json'), 'w').write(json.dumps(meta, ensure_ascii=False, indent=2))
print(json.dumps(meta, ensure_ascii=False, indent=2))
PY
echo
echo "Запуск: $BIN/osrm-routed --algorithm ch --verbosity WARNING -i 127.0.0.1 -p 5000 $OUT/$REGION/$REGION.osrm"
echo "API:    ROUTER_URL=http://127.0.0.1:5000 ROUTER_NAME=osrm-$REGION uvicorn app.main:app --no-access-log"
