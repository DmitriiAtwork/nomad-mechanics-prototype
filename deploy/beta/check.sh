#!/bin/sh
# Проверка доступности закрытой беты (#30): API по HTTPS, контейнеры, последняя копия, объём S3, диск.
#   ./check.sh            — с VPS;   ./check.sh api-beta.example.kz — домен явно
set -u
cd "$(dirname "$0")"
DOMAIN="${1:-$(grep '^API_DOMAIN=' .env | cut -d= -f2)}"
rc=0
say() { printf '%s %s\n' "$1" "$2"; [ "$1" = FAIL ] && rc=1; return 0; }

h=$(curl -fsS --max-time 10 "https://$DOMAIN/v1/health" 2>/dev/null) \
  && say PASS "API https://$DOMAIN/v1/health: $h" || say FAIL "API https://$DOMAIN/v1/health недоступен"
for s in db api caddy; do
  st=$(docker compose ps --format '{{.Service}} {{.Health}} {{.State}}' | awk -v s=$s '$1==s{print $2" "$3}')
  case "$st" in *unhealthy*|"") say FAIL "контейнер $s: ${st:-не запущен}";; *) say PASS "контейнер $s: $st";; esac
done
docker compose run --rm -T ops python -m app.ops backup status && rm -f /var/lib/nomad-beta/BACKUP_FAILED || rc=1
[ -f /var/lib/nomad-beta/BACKUP_FAILED ] && say FAIL "флаг ошибки копии от $(cat /var/lib/nomad-beta/BACKUP_FAILED)"
docker compose run --rm -T ops python -m app.ops usage || rc=1
use=$(df -P / | awk 'NR==2{print $5}' | tr -d %)
[ "$use" -lt 80 ] && say PASS "диск VPS: $use %" || say FAIL "диск VPS: $use % (порог 80 %)"
exit $rc
