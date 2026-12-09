#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
[[ "$CI" == true && "$APP_ENV" == testing && "$DB_CONNECTION" == mysql && "$DB_DATABASE" == demian_test && "$DB_HOST" == 127.0.0.1 && "$DB_USERNAME" == root ]] || exit 2
[[ "$GITHUB_SHA" =~ ^[a-f0-9]{40}$ ]] || exit 2
export MYSQL_PWD="$DB_PASSWORD"
tmp="$(mktemp -d)"
source_created=0
target_created=0
user_created=0
root_mysql() { mysql -h "$DB_HOST" -P "$DB_PORT" -u root "$@"; }
cleanup() {
    if [[ "$user_created" == 1 ]]; then root_mysql -e "DROP USER 'dea55_restore_writer'@'%';" || true; fi
    if [[ "$target_created" == 1 ]]; then root_mysql -e 'DROP DATABASE dea55_restore_test;' || true; fi
    if [[ "$source_created" == 1 ]]; then root_mysql -e 'DROP DATABASE dea55_source_test;' || true; fi
    rm -rf -- "$tmp"
}
trap cleanup EXIT
mkdir "$tmp/source" "$tmp/independent" "$tmp/transfer"
root_mysql -e 'CREATE DATABASE dea55_source_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;'
source_created=1
root_mysql -e 'CREATE DATABASE dea55_restore_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;'
target_created=1
export DEA55_ARCHIVE_KEY="$(openssl rand -hex 32)"
export DEA55_RECEIPT_KEY="$(openssl rand -hex 32)"
export DEA55_INVENTORY_KEY="$(openssl rand -hex 32)"
export DEA55_AUDIT_KEY="$(openssl rand -hex 32)"
export DEA55_ANALYTICS_KEY="$(openssl rand -hex 32)"
DB_DATABASE=dea55_source_test php artisan migrate --force --no-interaction
DB_DATABASE=dea55_source_test timeout 120 php tools/architecture/dea55_recovery.php seed > "$tmp/independent/source.json"
test -s "$tmp/independent/source.json"
mysqldump -h "$DB_HOST" -P "$DB_PORT" -u root --single-transaction --quick --no-tablespaces --set-gtid-purged=OFF --skip-comments --skip-dump-date dea55_source_test |
    gzip -6 | php tools/architecture/backup_envelope.php seal > "$tmp/source/snapshot.enc"
test -s "$tmp/source/snapshot.enc"
php tools/architecture/backup_envelope.php receipt "$tmp/independent/source.json" < "$tmp/source/snapshot.enc" > "$tmp/independent/receipt.json"
cp -- "$tmp/source/snapshot.enc" "$tmp/transfer/snapshot.enc"
cp -- "$tmp/transfer/snapshot.enc" "$tmp/transfer/tampered.enc"
printf 'corruption' >> "$tmp/transfer/tampered.enc"
if php tools/architecture/backup_envelope.php verify-open "$tmp/independent/source.json" "$tmp/independent/receipt.json" < "$tmp/transfer/tampered.enc" > "$tmp/rejected"; then exit 1; fi
[[ ! -s "$tmp/rejected" ]]
if DEA55_ARCHIVE_KEY="$(openssl rand -hex 32)" php tools/architecture/backup_envelope.php verify-open "$tmp/independent/source.json" "$tmp/independent/receipt.json" < "$tmp/transfer/snapshot.enc" > "$tmp/rejected"; then exit 1; fi
[[ ! -s "$tmp/rejected" ]]
cp "$tmp/independent/source.json" "$tmp/transfer/tampered-evidence.json"
printf ' ' >> "$tmp/transfer/tampered-evidence.json"
if php tools/architecture/backup_envelope.php verify-open "$tmp/transfer/tampered-evidence.json" "$tmp/independent/receipt.json" < "$tmp/transfer/snapshot.enc" > "$tmp/rejected"; then exit 1; fi
[[ ! -s "$tmp/rejected" ]]
writer_password="$(openssl rand -hex 32)"
root_mysql -e "CREATE USER 'dea55_restore_writer'@'%' IDENTIFIED BY '$writer_password';"
user_created=1
root_mysql -e "GRANT ALL PRIVILEGES ON dea55_restore_test.* TO 'dea55_restore_writer'@'%';"
writer_mysql() { MYSQL_PWD="$writer_password" mysql -h "$DB_HOST" -P "$DB_PORT" -u dea55_restore_writer "$@"; }
if writer_mysql dea55_source_test -e 'SELECT COUNT(*) FROM dea_tenants;' >/dev/null 2>"$tmp/denied"; then exit 1; fi
grep -Eq 'ERROR (1044|1142)' "$tmp/denied"
if writer_mysql dea55_source_test -e 'DELETE FROM dea_tenants WHERE 1=0;' >/dev/null 2>"$tmp/denied"; then exit 1; fi
grep -Eq 'ERROR (1044|1142)' "$tmp/denied"
[[ "$(root_mysql -N -B -e "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA='dea55_restore_test';")" == 0 ]]
started="$(date +%s%N)"
php tools/architecture/backup_envelope.php verify-open "$tmp/independent/source.json" "$tmp/independent/receipt.json" < "$tmp/transfer/snapshot.enc" |
    gzip -dc | writer_mysql --binary-mode dea55_restore_test
DB_DATABASE=dea55_restore_test timeout 120 php tools/architecture/dea55_recovery.php restore < "$tmp/independent/source.json" > "$tmp/restore-report.json"
elapsed="$(( ($(date +%s%N) - started) / 1000000 ))"
[[ "$elapsed" -ge 0 && "$elapsed" -lt 120000 ]]
DB_DATABASE=dea55_source_test timeout 120 php tools/architecture/dea55_recovery.php compare < "$tmp/independent/source.json"
mkdir -p docs/acceptance-lab
php -r '$v=json_decode(file_get_contents($argv[1]),true,32,JSON_THROW_ON_ERROR);if($v["status"]!=="passed"||$v["sourceSha"]!==getenv("GITHUB_SHA"))exit(3);$v["authenticatedBackup"]=true;$v["independentReceiptSimulationPassed"]=true;$v["tamperedArchiveDenied"]=true;$v["wrongKeyDenied"]=true;$v["tamperedEvidenceDenied"]=true;$v["sourceGrantDenied"]=true;$v["sourcePreserved"]=true;$v["restoreAndVerificationMs"]=(int)$argv[2];$v["laboratoryBudgetMs"]=120000;$v["productionRpoSeconds"]=null;$v["productionRtoSeconds"]=null;echo json_encode($v,JSON_THROW_ON_ERROR|JSON_PRETTY_PRINT).PHP_EOL;' "$tmp/restore-report.json" "$elapsed" > docs/acceptance-lab/dea55-recovery.json
cat docs/acceptance-lab/dea55-recovery.json
