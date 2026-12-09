#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")/../.."
[[ "${GITHUB_ACTIONS:-}" == true ]] || { echo "Dedicated disposable GitHub runner required"; exit 1; }
[[ -z "${DOCKER_HOST:-}" && -z "${DOCKER_CONTEXT:-}" && "$(docker context show)" == default ]] || exit 1
export APP_ENV=testing DEMIAN_DEA60_REAL_REDIS=yes DEMIAN_DEA60_ENABLED=true
export DEMIAN_DEA60_NAMESPACE="lab-$(openssl rand -hex 8)"
export DEMIAN_DEA60_REDIS_HOST=127.0.0.1 DEMIAN_DEA60_REDIS_PORT=16360
export DEMIAN_DEA60_REDIS_PASSWORD
DEMIAN_DEA60_REDIS_PASSWORD="$(openssl rand -hex 32)"
echo "::add-mask::$DEMIAN_DEA60_REDIS_PASSWORD"
work="$(mktemp -d)"
name="dea60-$(openssl rand -hex 8)"
cleanup(){ docker rm -f "$name" >/dev/null 2>&1 || true; rm -rf -- "$work"; }
trap cleanup EXIT
# Private config on disposable runner; no published non-loopback port.
printf 'bind 0.0.0.0\nprotected-mode yes\nrequirepass %s\nmaxmemory 64mb\nmaxmemory-policy noeviction\nsave ""\nappendonly no\n' "$DEMIAN_DEA60_REDIS_PASSWORD" > "$work/redis.conf"
chmod 644 "$work/redis.conf"
docker run -d --name "$name" -p 127.0.0.1:16360:6379 --memory 128m --mount "type=bind,source=$work/redis.conf,target=/usr/local/etc/redis/redis.conf,readonly" redis:7.4-alpine redis-server /usr/local/etc/redis/redis.conf >/dev/null
for i in {1..30}; do
    if php -r '$r=new Redis;try{$r->connect("127.0.0.1",16360,.2);$r->auth(getenv("DEMIAN_DEA60_REDIS_PASSWORD"));exit($r->ping()?0:1);}catch(Throwable){exit(1);}' ; then break; fi
    sleep 1
done
vendor/bin/phpunit tests/Feature/EnterprisePerformanceTest.php
vendor/bin/phpunit tests/Integration/EnterprisePerformanceRedisTest.php
# Independent PHP processes, not fake in-memory cache; bounded parallel workload.
started="$(date +%s%N)"
seq 1 100 | xargs -P 16 -I '{}' sh -c 'php ops/performance/cache_probe.php probe > "$1/result-$2"' _ "$work" '{}'
elapsed_ms="$(( ($(date +%s%N)-started)/1000000 ))"
loads="$(php ops/performance/cache_probe.php count)"
[[ "$loads" == 1 ]]
ok="$(grep -l '^ok$' "$work"/result-* | wc -l)"
busy="$(awk '/^busy$/{n++} END{print n+0}' "$work"/result-*)"
[[ "$((ok+busy))" == 100 && "$ok" -ge 1 ]]
# Actual dependency outage: cache falls back to bounded immutable local source.
docker stop "$name" >/dev/null
[[ "$(php ops/performance/cache_probe.php outage)" == fallback ]]
mkdir -p "$RUNNER_TEMP/dea60"
python3 - "$RUNNER_TEMP/dea60/performance.json" "$loads" "$ok" "$busy" "$elapsed_ms" <<'PY'
import json,os,sys
with open(sys.argv[1],"w") as f:
    json.dump({"schema":"demian.dea60.lab.v1","source_commit":os.environ["GITHUB_SHA"],"synthetic_requests":100,"parallel_processes":16,"source_loads":int(sys.argv[2]),"completed":int(sys.argv[3]),"backpressure":int(sys.argv[4]),"elapsed_ms":int(sys.argv[5]),"redis_outage_fallback":True,"production_capacity_certified":False},f,indent=2)
PY
