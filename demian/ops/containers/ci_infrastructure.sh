#!/usr/bin/env bash
# Isolated test only; never use a production Docker context.
set -Eeuo pipefail
cd "$(dirname "$0")/../.."
[[ "${GITHUB_ACTIONS:-}" == true || "${DEMIAN_ALLOW_LOCAL_LAB:-}" == yes ]] || { echo "Explicit disposable lab acknowledgement required"; exit 1; }
[[ -z "${DOCKER_HOST:-}" && -z "${DOCKER_CONTEXT:-}" ]] || { echo "Remote Docker context rejected"; exit 1; }
[[ "$(docker context show)" == default ]] || { echo "Default local context required"; exit 1; }
# A single canonical runtime; reject attempts to select retired Dockerfiles.
[[ "${DEMIAN_LAB_RUNTIME:-alpine}" == alpine ]] || { echo "Unsupported disposable runtime" >&2; exit 1; }
[[ -z "${DEMIAN_LAB_DOCKERFILE:-}" || "$DEMIAN_LAB_DOCKERFILE" == ops/containers/Dockerfile ]] || { echo "Noncanonical Dockerfile rejected" >&2; exit 1; }
export SOURCE_COMMIT="${GITHUB_SHA:-$(git rev-parse HEAD)}"
[[ "$SOURCE_COMMIT" =~ ^[0-9a-f]{40}$ ]] || exit 1
[[ "$(git rev-parse HEAD)" == "$SOURCE_COMMIT" ]] || { echo "Source mismatch"; exit 1; }
export DEMIAN_LAB_SECRETS
DEMIAN_LAB_SECRETS="$(mktemp -d)"
chmod 700 "$DEMIAN_LAB_SECRETS"
# Compose bind-mounted secret files need to be readable by the non-root runtime;
# the private parent directory protects them on the lab host.
printf 'base64:%s' "$(openssl rand -base64 32)" > "$DEMIAN_LAB_SECRETS/app_key"
openssl rand -hex 32 | tr -d '\n' > "$DEMIAN_LAB_SECRETS/db_password"
openssl rand -hex 32 | tr -d '\n' > "$DEMIAN_LAB_SECRETS/db_root_password"
chmod 644 "$DEMIAN_LAB_SECRETS/"*
project="dea58-$(openssl rand -hex 6)"
compose=(docker compose --project-name "$project" -f ops/containers/compose.lab.yml)
cleanup() {
    "${compose[@]}" down -v --remove-orphans >/dev/null 2>&1 || true
    rm -rf -- "$DEMIAN_LAB_SECRETS"
}
trap cleanup EXIT
# Do not print Compose config, container env, or secret values.
"${compose[@]}" config --quiet
"${compose[@]}" build app
"${compose[@]}" up -d --wait --wait-timeout 180 database
# One explicit migration task; startup never migrates.
"${compose[@]}" run --rm --no-deps app php artisan migrate --force --no-interaction
"${compose[@]}" run --rm --no-deps app php artisan migrate --force --no-interaction
if "${compose[@]}" run --rm --no-deps -e APP_KEY=invalid-direct-key app php -v; then
    echo "Unsafe direct secret accepted"; exit 1
fi
if "${compose[@]}" run --rm --no-deps -e APP_DEBUG=true app php -v; then
    echo "Unsafe debug configuration accepted"; exit 1
fi
if "${compose[@]}" run --rm --no-deps -e DEMIAN_COUPONS_ISSUE_ENABLED=true app php -v; then
    echo "Unsafe financial configuration accepted"; exit 1
fi
# Exercise the added optional reward switches and ambiguous nonempty values.
for assignment in DEMIAN_COUPONS_CAMPAIGNS_ENABLED=true DEMIAN_COUPONS_DELIVERY_SUPPORT_ENABLED=on DEMIAN_ARCADE_DRIFT_PRIZES_ENABLED=1 DEMIAN_WEEKLY_SETTLEMENT_ENABLED=yes; do
    if "${compose[@]}" run --rm --no-deps -e "$assignment" app php -v; then
        echo "Unsafe optional financial flag accepted" >&2; exit 1
    fi
done
"${compose[@]}" up -d --wait --wait-timeout 120 app
db_id="$("${compose[@]}" ps -q database)"
[[ -n "$db_id" ]]
[[ "$(docker inspect -f '{{len .HostConfig.PortBindings}}' "$db_id")" == 0 ]]
app_id="$("${compose[@]}" ps -q app)"
[[ -n "$app_id" ]]
export DEMIAN_LAB_IMAGE_ID
DEMIAN_LAB_IMAGE_ID="$(docker inspect -f '{{.Image}}' "$app_id")"
[[ "$DEMIAN_LAB_IMAGE_ID" =~ ^sha256:[a-f0-9]{64}$ ]]
[[ "$(docker image inspect -f '{{.Id}}' "demian-backend-lab:$SOURCE_COMMIT")" == "$DEMIAN_LAB_IMAGE_ID" ]]
[[ "$(docker inspect -f '{{.Config.User}}' "$app_id")" == 10001:10001 ]]
[[ "$(docker inspect -f '{{.HostConfig.ReadonlyRootfs}}' "$app_id")" == true ]]
[[ "$(docker inspect -f '{{json .HostConfig.CapDrop}}' "$app_id")" == '["ALL"]' ]]
[[ "$(docker inspect -f '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$app_id")" == "$SOURCE_COMMIT" ]]
"${compose[@]}" exec -T app sh -c 'test "$(id -u)" = 10001 && ! touch /var/www/html/immutable-probe'
base=http://127.0.0.1:18058
curl -fsS --max-time 10 "$base/up" >/dev/null
curl -fsS --max-time 10 -D "$DEMIAN_LAB_SECRETS/headers" "$base/api/v1/arcade/health" | python3 -c 'import json,os,sys; assert json.load(sys.stdin)=={"status":"ok","release":os.environ["SOURCE_COMMIT"]}'
grep -qi '^cache-control:.*no-store' "$DEMIAN_LAB_SECRETS/headers"
for path in /.env /.git/config /composer.json /storage/logs/laravel.log; do
    code="$(curl -sS --max-time 10 -o /dev/null -w '%{http_code}' "$base$path")"
    [[ "$code" == 403 || "$code" == 404 ]] || { echo "Unexpected private path status: $code"; exit 1; }
done
"${compose[@]}" stop database
code="$(curl -sS --max-time 30 -o "$DEMIAN_LAB_SECRETS/unready.json" -w '%{http_code}' "$base/api/v1/arcade/health")"
[[ "$code" == 503 ]] || { echo "Database outage readiness returned HTTP $code (expected 503)" >&2; exit 1; }
python3 -c 'import json,os,sys; assert json.load(open(sys.argv[1]))=={"status":"unavailable","release":os.environ["SOURCE_COMMIT"]}' "$DEMIAN_LAB_SECRETS/unready.json"
curl -fsS --max-time 10 "$base/up" >/dev/null
"${compose[@]}" up -d --wait --wait-timeout 180 database
for attempt in {1..15}; do
    if curl -fsS --max-time 10 "$base/api/v1/arcade/health" >/dev/null; then break; fi
    sleep 2
done
curl -fsS --max-time 10 "$base/api/v1/arcade/health" >/dev/null
# Emit only aggregate evidence after real checks; no credentials or raw logs.
output="${RUNNER_TEMP:-/tmp}/dea58"
mkdir -p "$output"
python3 - "$output/infrastructure.json" <<'PY'
import json,os,sys
with open(sys.argv[1],"w") as f:
    json.dump({"schema":"demian.dea58.lab.v1","source_commit":os.environ["SOURCE_COMMIT"],"image_id":os.environ["DEMIAN_LAB_IMAGE_ID"],"runtime":"alpine","non_root":True,"read_only":True,"capabilities_dropped":True,"migration_rerun":True,"secret_and_flag_rejection":True,"private_paths_denied":True,"database_outage_readiness_503":True,"liveness_during_outage":True,"readiness_recovered":True,"production_authorized":False},f,indent=2)
PY
