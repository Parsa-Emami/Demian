#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")/../.."
[[ "${GITHUB_ACTIONS:-}" == true || "${DEMIAN_ALLOW_LOCAL_LAB:-}" == yes ]] || { echo "Disposable lab acknowledgement required"; exit 1; }
[[ -z "${DOCKER_HOST:-}" && -z "${DOCKER_CONTEXT:-}" && "$(docker context show)" == default ]] || exit 1
export DEMIAN_OBSERVABILITY_SECRETS
DEMIAN_OBSERVABILITY_SECRETS="$(mktemp -d)"
chmod 700 "$DEMIAN_OBSERVABILITY_SECRETS"
openssl rand -hex 32 | tr -d '\n' > "$DEMIAN_OBSERVABILITY_SECRETS/grafana_password"
chmod 644 "$DEMIAN_OBSERVABILITY_SECRETS/grafana_password"
project="dea59-$(openssl rand -hex 6)"
compose=(docker compose --project-name "$project" -f ops/observability/compose.lab.yml)
cleanup() { "${compose[@]}" down -v --remove-orphans >/dev/null 2>&1 || true; rm -rf -- "$DEMIAN_OBSERVABILITY_SECRETS"; }
trap cleanup EXIT
"${compose[@]}" config --quiet
"${compose[@]}" up -d
"${compose[@]}" exec -T prometheus promtool check config /etc/prometheus/prometheus.yml
"${compose[@]}" exec -T prometheus promtool check rules /etc/prometheus/rules.yml
# Actual PHP encoder -> OTLP HTTP collector -> spanmetrics -> Prometheus.
send_span() {
    php -r 'require "app/Services/Observability/RequestTelemetry.php"; echo json_encode(\App\Services\Observability\RequestTelemetry::payload("legacy_run","POST",(int)$argv[1],(int)(microtime(true)*1e9),250000000),JSON_THROW_ON_ERROR);' "$1" |
        curl -fsS --max-time 3 -H 'Content-Type: application/json' --data-binary @- http://127.0.0.1:14318/v1/traces >/dev/null
}
for i in {1..30}; do
    if send_span 200; then break; fi
    sleep 2
done
send_span 200
send_span 503
query() {
    curl -fsS --max-time 5 -G --data-urlencode "query=$1" http://127.0.0.1:19059/api/v1/query
}
assert_metric() {
    query "$1" | python3 -c 'import json,sys; d=json.load(sys.stdin); assert d["status"]=="success" and any(float(x["value"][1])>=float(sys.argv[1]) for x in d["data"]["result"])' "$2"
}
for i in {1..30}; do
    if assert_metric 'sum(demian_span_calls_total{service_name="demian-api"})' 3; then break; fi
    sleep 2
done
assert_metric 'sum(demian_span_calls_total{service_name="demian-api",status_code="STATUS_CODE_ERROR"})' 1
assert_metric 'sum(demian_span_duration_seconds_bucket{service_name="demian-api",le="0.25"})' 3
for i in {1..30}; do
    if curl -fsS --max-time 3 http://127.0.0.1:13059/api/health >/dev/null; then break; fi
    sleep 2
done
# Avoid secret command-line arguments: read private password inside Python.
python3 - <<'PY'
import base64,json,os,urllib.request
from pathlib import Path
password=(Path(os.environ["DEMIAN_OBSERVABILITY_SECRETS"])/"grafana_password").read_text()
header=base64.b64encode(("admin:"+password).encode()).decode()
request=urllib.request.Request("http://127.0.0.1:13059/api/dashboards/uid/demian-dea59",headers={"Authorization":"Basic "+header})
with urllib.request.urlopen(request,timeout=10) as response:
    dashboard=json.load(response)["dashboard"]
assert dashboard["uid"]=="demian-dea59" and len(dashboard["panels"])==4
PY
output="${RUNNER_TEMP:-/tmp}/dea59"
mkdir -p "$output"
python3 - "$output/observability.json" <<'PY'
import json,os,subprocess,sys
sha=subprocess.check_output(["git","rev-parse","HEAD"],text=True).strip()
with open(sys.argv[1],"w") as f:
    json.dump({"schema":"demian.dea59.lab.v1","source_commit":sha,"otlp_ingest":True,"request_counter":True,"error_counter":True,"duration_histogram":True,"prometheus_rules_valid":True,"grafana_dashboard_provisioned":True,"production_authorized":False},f,indent=2)
PY
