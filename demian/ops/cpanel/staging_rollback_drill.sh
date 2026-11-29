#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
[[ "$#" -eq 6 ]] || { echo 'Usage: staging_rollback_drill.sh ROOT CANDIDATE_SHA PRIOR_SHA HTTPS_ORIGIN PHP_BIN APPROVAL' >&2; exit 2; }
root="$1"; candidate="$2"; prior="$3"; origin="$4"; php_bin="$5"
[[ "$root" == "$HOME/"* && "$root" == *staging* && "$root" != *..* ]] || exit 2
[[ "$origin" =~ ^https://[A-Za-z0-9.-]*staging[A-Za-z0-9.-]*$ ]] || exit 2
[[ "$candidate" =~ ^[a-f0-9]{40}$ && "$prior" =~ ^[a-f0-9]{40}$ && "$candidate" != "$prior" ]] || exit 2
[[ "$6" == STAGING_EXCLUSIVE_WINDOW_DB_COMPATIBLE && -f "$root/shared/.env" ]] || exit 2
grep -Fxq 'APP_ENV=staging' "$root/shared/.env"
[[ -L "$root/current" && "$(readlink -f "$root/current")" == "$root/releases/$candidate" ]] || exit 1
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$here/staging_acceptance.sh" "$root" "$candidate" "$php_bin" "$origin" >/dev/null
bash "$here/rollback.sh" "$root" "$prior" "$origin" "$php_bin" ROLLBACK_CODE_ONLY_DB_COMPATIBLE "$candidate" >&2
if ! bash "$here/rollback.sh" "$root" "$candidate" "$origin" "$php_bin" ROLLBACK_CODE_ONLY_DB_COMPATIBLE "$prior" >&2; then
    echo 'Candidate recovery failed. Check current staging release before resuming deployments.' >&2
    exit 1
fi
bash "$here/staging_acceptance.sh" "$root" "$candidate" "$php_bin" "$origin" >/dev/null
printf '{"schema":1,"kind":"staging-code-rollback-drill","candidate":"%s","prior":"%s","candidateRestored":true,"completedAt":"%s"}\n' \
    "$candidate" "$prior" "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
