#!/bin/sh
set -eu
fail() { printf '%s\n' "Container configuration rejected: $1" >&2; exit 1; }
[ "$(id -u)" -ne 0 ] || fail "root runtime prohibited"
case "${APP_ENV:-}" in staging|production) ;; *) fail "explicit staging or production environment required";; esac
[ "${APP_DEBUG:-}" = false ] || fail "APP_DEBUG must be false"
[ "${DB_CONNECTION:-}" = mysql ] || fail "explicit MySQL connection required"
[ -n "${DB_HOST:-}" ] && [ -n "${DB_DATABASE:-}" ] && [ -n "${DB_USERNAME:-}" ] || fail "database configuration missing"
[ "${DB_USERNAME}" != root ] || fail "root database account prohibited"
[ "${CACHE_STORE:-}" = database ] && [ "${SESSION_DRIVER:-}" = database ] && [ "${QUEUE_CONNECTION:-}" = database ] || fail "shared database-backed state required"
[ -z "${APP_KEY:-}" ] && [ -z "${DB_PASSWORD:-}" ] || fail "use mounted secret files, not plaintext environment"
[ -r /run/secrets/app_key ] && [ -r /run/secrets/db_password ] || fail "secret files missing"
APP_KEY="$(cat /run/secrets/app_key)"
DB_PASSWORD="$(cat /run/secrets/db_password)"
export APP_KEY DB_PASSWORD
php -r '$key=getenv("APP_KEY");$raw=str_starts_with($key,"base64:")?base64_decode(substr($key,7),true):false;exit(is_string($raw)&&strlen($raw)===32?0:1);' || fail "invalid application key"
[ -n "$DB_PASSWORD" ] || fail "empty database password"
[ "${DEMIAN_ARCADE_API_ONLY:-}" = true ] || fail "API-only profile required"
# This image is a candidate only; no production financial activation.
for value in "${DEMIAN_COUPONS_POLICY_APPROVED:-}" "${DEMIAN_COUPONS_ISSUE_ENABLED:-}" "${DEMIAN_COUPONS_AUTO_ISSUE_ENABLED:-}" "${DEMIAN_COUPONS_CAFE_ENABLED:-}" "${DEMIAN_COUPONS_MANUAL_GIFTS_ENABLED:-}" "${DEMIAN_ARCADE_WEEKLY_SETTLEMENT_ENABLED:-}" "${DEMIAN_WEEKLY_AUTO_AWARDS_ENABLED:-}"; do
    [ "$value" = false ] || fail "financial flags must be explicitly disabled"
done
# Other reward/financial switches are optional only when absent; malformed,
# empty or enabled values fail closed before any application boot.
for name in DEMIAN_COUPONS_CAMPAIGNS_ENABLED DEMIAN_COUPONS_DELIVERY_SUPPORT_ENABLED \
    DEMIAN_ARCADE_DRIFT_PRIZES_ENABLED DEMIAN_ARCADE_CRITTERS_PRIZES_ENABLED \
    DEMIAN_ARCADE_COFFEE_PRIZES_ENABLED DEMIAN_ARCADE_AFTER_HOURS_PRIZES_ENABLED \
    DEMIAN_ARCADE_CAFE_RUSH_PRIZES_ENABLED DEMIAN_AFTER_HOURS_ROUTE_PRIZES \
    DEMIAN_CAFE_RUSH_ROUTE_PRIZES DEMIAN_OPEN_WORLD_ROUTE_PRIZES \
    DEMIAN_WEEKLY_SETTLEMENT_ENABLED DEMIAN_QUIET_HOURS_ENABLED; do
    # Indirection is performed by PHP getenv, not shell eval.
    php -r '$v=getenv($argv[1]); exit($v===false||$v==="false"||$v==="0"?0:1);' "$name" || fail "unsafe financial flag $name"
done
if [ "$APP_ENV" = production ]; then
    case "${APP_URL:-}" in https://*) ;; *) fail "HTTPS application URL required";; esac
    [ "${SESSION_SECURE_COOKIE:-}" = true ] || fail "secure cookies required"
fi
umask 027
mkdir -p storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs bootstrap/cache
# No automatic migrations, key generation, seeding, or external jobs at startup.
exec "$@"
