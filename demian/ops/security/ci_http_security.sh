#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")/../.."
[[ "${GITHUB_ACTIONS:-}" == true ]] || exit 1
work="$(mktemp -d)"
pid=''
cleanup(){ if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi; rm -rf -- "$work"; }
trap cleanup EXIT
export APP_ENV=testing APP_DEBUG=false CACHE_STORE=array SESSION_DRIVER=array QUEUE_CONNECTION=sync DB_CONNECTION=sqlite
export DB_DATABASE="$work/lab.sqlite"
export APP_KEY
APP_KEY="base64:$(openssl rand -base64 32)"
touch "$DB_DATABASE"
php artisan migrate --force --no-interaction >/dev/null
php artisan serve --host=127.0.0.1 --port=18662 >"$work/server.log" 2>&1 &
pid=$!
base=http://127.0.0.1:18662
for i in {1..30}; do
    if curl -fsS --max-time 2 "$base/up" >/dev/null; then break; fi
    sleep 1
done
check(){
    expected="$1"; shift
    code="$(curl --max-time 5 -sS -o "$work/body.json" -w '%{http_code}' -H 'Accept: application/json' "$@")"
    [[ "$code" == "$expected" ]] || { echo "Expected HTTP $expected, received $code"; exit 1; }
}
check 200 "$base/api/v1/arcade/health"
python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); assert set(d)=={"status","release"} and d["status"]=="ok"' "$work/body.json"
check 401 "$base/api/v1/arcade/player"
check 401 -H 'Authorization: Bearer invalid' "$base/api/v1/arcade/player"
check 401 -H "Authorization: Bearer $(printf 'a%.0s' {1..64}), Bearer $(printf 'b%.0s' {1..64})" "$base/api/v1/arcade/player"
python3 -c 'import sys; open(sys.argv[1],"wb").write(b"x"*262145)' "$work/large"
check 413 -X POST -H 'Content-Type: application/octet-stream' --data-binary @"$work/large" "$base/api/v1/arcade/runs"
for route in /.env /.git/config /composer.json /storage/logs/laravel.log; do
    code="$(curl -sS --max-time 5 -o /dev/null -w '%{http_code}' "$base$route")"
    [[ "$code" == 403 || "$code" == 404 ]] || { echo "Private file route not denied"; exit 1; }
done
echo "Local HTTP security contracts passed; no external targets contacted."
