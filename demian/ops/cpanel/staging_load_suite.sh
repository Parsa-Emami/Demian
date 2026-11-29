#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
[[ "$#" -eq 5 ]] || { echo 'Usage: staging_load_suite.sh HTTPS_ORIGIN SOURCE_SHA IDENTITIES.json NEW_REPORT_DIR APPROVAL' >&2; exit 2; }
origin="$1"; sha="$2"; identities="$(realpath -e -- "$3")"; output="$4"; approval="$5"
[[ "$origin" =~ ^https://[A-Za-z0-9.-]*staging[A-Za-z0-9.-]*$ && "$sha" =~ ^[a-f0-9]{40}$ ]] || exit 2
[[ "$approval" == DEMIAN_STAGING_50_USER_LOAD_AUTHORIZED && -f "$identities" && ! -L "$3" ]] || exit 2
[[ "$(stat -c '%a' "$identities")" =~ ^[46]00$ ]] || exit 2
for command in k6 curl node sha256sum; do command -v "$command" >/dev/null; done
source_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
mkdir -m 700 -- "$output"
output="$(realpath -e -- "$output")"
export DEMIAN_BASE_URL="$origin" DEMIAN_TARGET=staging DEMIAN_LOAD_APPROVED=YES DEMIAN_WRITE_LOAD_APPROVED=YES
export DEMIAN_REPLAY_LOAD_APPROVED=YES DEMIAN_STAGING_IDENTITIES_FILE="$identities"
probe() {
    curl -fsS --proto '=https' --max-time 15 -H 'Cache-Control: no-cache' "$origin/api/v1/arcade/health" |
        node -e 'const x=JSON.parse(require("fs").readFileSync(0,"utf8")); if (x.status!=="ok" || x.release!==process.argv[1]) process.exit(1)' "$sha"
}
run() {
    local scenario="$1" profile="$2"
    probe
    export DEMIAN_TEST_RUN_ID
    DEMIAN_TEST_RUN_ID="$(node -p 'require("crypto").randomBytes(4).toString("hex")')"
    k6 run --summary-trend-stats "avg,min,med,max,p(95),p(99)" --summary-export "$output/$scenario.json" "$source_root/tools/load/$profile" > "$output/$scenario.log" 2>&1
    node "$source_root/tools/load/assess_phase10_k6.mjs" --target=staging --approval="$approval" \
        --scenario="$scenario" --input="$output/$scenario.json" > "$output/$scenario.assessment.json"
    probe
}
run read_only cpanel_50_active.js
run account_write cpanel_50_writes_staging.js
run verified_replay cpanel_50_verified_replays_staging.js
printf '%s\n' "$sha" > "$output/release-sha.txt"
(cd "$output" && sha256sum -- *.json release-sha.txt > SHA256SUMS)
echo 'Three profiles passed local budgets. Attach provider LVE and MySQL evidence for human review.'
