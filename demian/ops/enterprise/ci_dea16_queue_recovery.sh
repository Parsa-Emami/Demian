#!/usr/bin/env bash
set -Eeuo pipefail
[[ "$CI" == true && "$APP_ENV" == testing && "$DB_CONNECTION" == mysql && "$DB_DATABASE" == demian_test && "$DB_HOST" == 127.0.0.1 && "$DB_USERNAME" == root ]] || exit 2
export MYSQL_PWD="$DB_PASSWORD"
mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USERNAME" -e 'CREATE DATABASE dea16_queue_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;'
workdir="$(mktemp -d)"
pids=()
cleanup() {
    for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; done
    for pid in "${pids[@]}"; do wait "$pid" 2>/dev/null || true; done
    rm -rf -- "$workdir"
    mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USERNAME" -e 'DROP DATABASE dea16_queue_test;'
}
trap cleanup EXIT
export DB_DATABASE=dea16_queue_test QUEUE_CONNECTION=database DB_QUEUE_CONNECTION=mysql DB_QUEUE_TABLE=jobs DB_QUEUE_RETRY_AFTER=90 CACHE_STORE=database SESSION_DRIVER=array
php artisan migrate --force --no-interaction
php tools/architecture/dea16_queue_recovery.php seed
run_workers() {
    local mode="$1"
    for n in 1 2; do
        timeout 75 php artisan queue:work database --queue=dea-tenant-reports --tries=3 --timeout=30 --sleep=1 --no-interaction "$mode" > "$workdir/worker-$n.log" 2>&1 &
        pids+=("$!")
    done
    for pid in "${pids[@]}"; do wait "$pid"; done
    pids=()
}
run_workers --once
php tools/architecture/dea16_queue_recovery.php after-two
run_workers --stop-when-empty
mkdir -p docs/acceptance-lab
php tools/architecture/dea16_queue_recovery.php verify > docs/acceptance-lab/dea16-queue-recovery.json
cat docs/acceptance-lab/dea16-queue-recovery.json
