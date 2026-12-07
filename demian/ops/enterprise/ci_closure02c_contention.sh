#!/usr/bin/env bash
set -Eeuo pipefail
[[ "$CI" == true && "$APP_ENV" == testing && "$DB_CONNECTION" == mysql && "$DB_DATABASE" == demian_test && "$DB_HOST" == 127.0.0.1 && "$DB_USERNAME" == root ]] || exit 2
export MYSQL_PWD="$DB_PASSWORD"
mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USERNAME" -e 'CREATE DATABASE closure02c_contention_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;'
trap 'mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USERNAME" -e "DROP DATABASE closure02c_contention_test;"' EXIT
export DB_DATABASE=closure02c_contention_test
php artisan migrate --force --no-interaction
mkdir -p docs/acceptance-lab
timeout 120 php tools/architecture/closure02c_contention.php > docs/acceptance-lab/closure02c-contention.json
cat docs/acceptance-lab/closure02c-contention.json
