#!/usr/bin/env bash
# Disposable CI only. Never use on a live or operator-supplied database.
set -Eeuo pipefail
[[ "$CI" == true && "$APP_ENV" == testing && "$DB_CONNECTION" == mysql && "$DB_DATABASE" == demian_test && "$DB_HOST" == 127.0.0.1 && "$DB_USERNAME" == root ]] || exit 2
export MYSQL_PWD="$DB_PASSWORD"
tmp="$(mktemp -d)"
chmod 700 "$tmp"
source_created=0
restore_created=0
reader_created=0
writer_created=0
root_mysql() { mysql -h "$DB_HOST" -P "$DB_PORT" -u root "$@"; }
cleanup() {
    if [[ "$writer_created" == 1 ]]; then root_mysql -e "DROP USER 'dea02d_native_writer'@'%';" || true; fi
    if [[ "$reader_created" == 1 ]]; then root_mysql -e "DROP USER 'dea02d_reader'@'%';" || true; fi
    if [[ "$restore_created" == 1 ]]; then root_mysql -e 'DROP DATABASE dea02d_restore_test;' || true; fi
    if [[ "$source_created" == 1 ]]; then root_mysql -e 'DROP DATABASE dea02d_source_test;' || true; fi
    rm -rf -- "$tmp"
}
trap cleanup EXIT
root_mysql -e 'CREATE DATABASE dea02d_source_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;'
source_created=1
root_mysql -e 'CREATE DATABASE dea02d_restore_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;'
restore_created=1
export DB_DATABASE=dea02d_source_test
php artisan migrate --force --no-interaction
root_mysql "$DB_DATABASE" <<'SQL'
INSERT INTO arcade_referral_costs (month, spend_irr, updated_at)
VALUES ('2026-10',100,'2026-12-07 10:00:00'),('2026-11',200,'2026-12-07 10:00:00');
INSERT INTO arcade_players (id,display_name,token_hash,created_at,updated_at)
VALUES ('62345678-1234-4abc-8def-123456789ab1','Fixture player',REPEAT('a',64),'2026-11-15 10:00:00','2026-11-15 10:00:00');
INSERT INTO arcade_runs (id,player_id,request_id,game_id,rules_version,character_slug,seed,track_width,score,status,started_at,expires_at,completed_at,created_at,updated_at)
VALUES ('72345678-1234-4abc-8def-123456789ab1','62345678-1234-4abc-8def-123456789ab1','82345678-1234-4abc-8def-123456789ab1','dino-run','fixture','darya',1,420,100,'verified','2026-11-15 10:00:00','2026-11-15 11:00:00','2026-11-15 10:00:00','2026-11-15 10:00:00','2026-11-15 10:00:00');
INSERT INTO arcade_leaderboard_entries (player_id,run_id,game_id,rules_version,period_key,score,achieved_at)
VALUES ('62345678-1234-4abc-8def-123456789ab1','72345678-1234-4abc-8def-123456789ab1','dino-run','fixture','weekly:tehran:2026-11-14',100,'2026-11-15 10:00:00');
INSERT INTO arcade_replays (run_id,transitions,created_at)
VALUES ('72345678-1234-4abc-8def-123456789ab1','[{"tick":0,"mask":1}]','2026-11-15 10:00:00');
INSERT INTO arcade_coupons (player_id,winner_id,code_hash,code_ciphertext,policy_version,discount_percent,currency,min_order_minor,max_discount_minor,status,issued_at,expires_at,redeemed_at,created_at,updated_at)
VALUES ('62345678-1234-4abc-8def-123456789ab1',NULL,SHA2('fixture-irr',256),'fixture','fixture',10,'IRR',100,10000,'redeemed','2026-11-15 10:00:00','2026-12-01 10:00:00','2026-11-15 10:00:00','2026-11-15 10:00:00','2026-11-15 10:00:00'),
('62345678-1234-4abc-8def-123456789ab1',NULL,SHA2('fixture-usd',256),'fixture','fixture',10,'USD',100,10000,'redeemed','2026-11-15 10:00:00','2026-12-01 10:00:00','2026-11-15 10:00:00','2026-11-15 10:00:00','2026-11-15 10:00:00');
INSERT INTO arcade_coupon_redemptions (coupon_id,reservation_id,order_hash,currency,channel,subtotal_minor,discount_minor,redeemed_at)
SELECT id,NULL,SHA2(CONCAT('fixture-order-',currency),256),currency,'in_cafe',IF(currency='IRR',10000,100),IF(currency='IRR',1000,10),'2026-11-15 10:00:00' FROM arcade_coupons;
SQL
reader_password="$(openssl rand -hex 32)"
root_mysql -e "CREATE USER 'dea02d_reader'@'%' IDENTIFIED BY '$reader_password';"
reader_created=1
root_mysql -e "GRANT SELECT ON dea02d_source_test.* TO 'dea02d_reader'@'%';"
reader_mysql() { MYSQL_PWD="$reader_password" mysql -h "$DB_HOST" -P "$DB_PORT" -u dea02d_reader dea02d_source_test "$@"; }
reader_mysql -N -B -e 'SHOW GRANTS FOR CURRENT_USER;' > "$tmp/grants"
[[ "$(wc -l < "$tmp/grants")" == 2 ]]
grep -F 'GRANT SELECT ON' "$tmp/grants" >/dev/null
root_mysql -N -B -e "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA='dea02d_source_test' AND (LEFT(TABLE_NAME,7)='arcade_' OR LEFT(TABLE_NAME,6)='event_') ORDER BY TABLE_NAME;" > "$tmp/tables"
[[ "$(wc -l < "$tmp/tables")" == 64 ]]
verify_legacy_write_denials() {
    local command="$1" schema="$2" table column sql
    while IFS= read -r table; do
        [[ "$table" =~ ^(arcade|event)_[a-z0-9_]+$ ]] || exit 2
        column="$(root_mysql -N -B -e "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA='$schema' AND TABLE_NAME='$table' ORDER BY ORDINAL_POSITION LIMIT 1;")"
        [[ "$column" =~ ^[a-zA-Z0-9_]+$ ]] || exit 2
        for sql in "DELETE FROM $table WHERE 1=0" "UPDATE $table SET $column=$column WHERE 1=0" "INSERT INTO $table ($column) SELECT $column FROM $table WHERE 1=0"; do
            if "$command" -e "$sql;" > /dev/null 2>"$tmp/denied"; then
                printf 'Unexpected legacy write grant for %s\n' "$table" >&2
                exit 1
            fi
            grep -Eq 'ERROR 1142' "$tmp/denied" || exit 1
        done
    done < "$tmp/tables"
}
verify_legacy_write_denials reader_mysql dea02d_source_test
export DEA_FENCE_EVIDENCE="$(sha256sum "$tmp/grants" | cut -d ' ' -f 1)"
export DEA_REHEARSAL_KEY="$(openssl rand -hex 32)"
DB_USERNAME=dea02d_reader DB_PASSWORD="$reader_password" php tools/architecture/closure02d_rehearsal.php inventory > "$tmp/source.json"
dump() { mysqldump -h "$DB_HOST" -P "$DB_PORT" -u root --single-transaction --quick --set-gtid-purged=OFF --no-tablespaces --skip-comments --skip-dump-date "$@"; }
dump dea02d_source_test > "$tmp/snapshot.sql"
test -s "$tmp/snapshot.sql"
openssl rand -base64 32 > "$tmp/key"
chmod 600 "$tmp/key"
openssl enc -aes-256-cbc -salt -pbkdf2 -iter 200000 -pass "file:$tmp/key" -in "$tmp/snapshot.sql" -out "$tmp/snapshot.enc"
rm -f "$tmp/snapshot.sql"
export DEA_BACKUP_EVIDENCE="$(sha256sum "$tmp/snapshot.enc" | cut -d ' ' -f 1)"
cp "$tmp/snapshot.enc" "$tmp/corrupt.enc"
printf 'tamper' >> "$tmp/corrupt.enc"
[[ "$(sha256sum "$tmp/corrupt.enc" | cut -d ' ' -f 1)" != "$DEA_BACKUP_EVIDENCE" ]]
[[ "$(sha256sum "$tmp/snapshot.enc" | cut -d ' ' -f 1)" == "$DEA_BACKUP_EVIDENCE" ]]
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass "file:$tmp/key" -in "$tmp/snapshot.enc" | root_mysql dea02d_restore_test
# Compare actual server DDL rather than client-specific dump preambles.
root_mysql -N -B -e "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA='dea02d_source_test' ORDER BY TABLE_NAME;" > "$tmp/source-tables"
root_mysql -N -B -e "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA='dea02d_restore_test' ORDER BY TABLE_NAME;" > "$tmp/restore-tables"
cmp "$tmp/source-tables" "$tmp/restore-tables"
# Compare effective charset/collation for every column independently of DDL spelling.
for schema in dea02d_source_test dea02d_restore_test; do
    root_mysql -N -B -e "SELECT TABLE_NAME, ORDINAL_POSITION, COLUMN_NAME, CHARACTER_SET_NAME, COLLATION_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA='$schema' ORDER BY TABLE_NAME, ORDINAL_POSITION;" > "$tmp/$schema-column-charsets"
done
cmp "$tmp/dea02d_source_test-column-charsets" "$tmp/dea02d_restore_test-column-charsets"
while IFS= read -r table; do
    [[ "$table" =~ ^[a-zA-Z0-9_]+$ ]] || exit 2
    root_mysql -N -B --raw dea02d_source_test -e "SHOW CREATE TABLE $table;" > "$tmp/source-schema"
    root_mysql -N -B --raw dea02d_restore_test -e "SHOW CREATE TABLE $table;" > "$tmp/restore-schema"
    # Independent key/constraint declaration order does not change semantics.
    # Preserve column order, every key definition (including composite order),
    # table options, comments and AUTO_INCREMENT exactly; no schema exclusions.
    if ! python3 - "$tmp/source-schema" "$tmp/restore-schema" <<'PY'
import difflib
import re
import sys
from pathlib import Path
def canonical(path):
    lines = Path(path).read_text().splitlines()
    if len(lines) < 3 or not re.search(r'\bCREATE TABLE\b', lines[0]):
        raise ValueError("Unexpected SHOW CREATE TABLE format")
    key = re.compile(r'^\s+(?:PRIMARY KEY|UNIQUE KEY|KEY|FULLTEXT KEY|SPATIAL KEY|CONSTRAINT|CHECK)\b')
    columns, constraints = [], []
    end = next((i for i,line in enumerate(lines[1:],1) if line.startswith(')')), None)
    if end is None:
        raise ValueError("Missing table options")
    for line in lines[1:end]:
        # A trailing comma is a declaration separator, not a key property.
        entry = line.rstrip().removesuffix(',')
        # MySQL restore can spell out the charset already implied by collation.
        # Effective column charsets/collations were independently compared above.
        # Include every character-column family, not only CHAR/VARCHAR.
        if re.match(r'^\s+`[^`]+`\s+(?:(?:char|varchar)\(\d+\)|(?:tiny|medium|long)?text|(?:enum|set)\(.*\))\s+CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci\b', entry):
            entry = entry.replace(' CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci', ' COLLATE utf8mb4_unicode_ci', 1)
        (constraints if key.match(line) else columns).append(entry)
    return [lines[0], *columns, *sorted(constraints), *lines[end:]]
a,b=map(canonical,sys.argv[1:])
if a!=b:
    print('\n'.join(difflib.unified_diff(a,b,fromfile='source fixture DDL',tofile='restored fixture DDL',lineterm='')),file=sys.stderr)
    sys.exit(1)
PY
    then
        printf 'Restored DDL differs for %s\n' "$table" >&2
        exit 1
    fi
done < "$tmp/source-tables"
DB_DATABASE=dea02d_restore_test php tools/architecture/closure02d_rehearsal.php inventory > "$tmp/restored.json"
# Decode and validate both inventories before comparing. Diagnostics identify
# only the fixed table and aggregate field, never row hashes or data.
python3 - "$tmp/source.json" "$tmp/restored.json" <<'PY'
import json
import sys
from pathlib import Path
def read(path, label):
    try:
        v=json.loads(Path(path).read_text())
    except (ValueError, UnicodeError):
        raise SystemExit(f"{label} inventory is not valid JSON")
    if not isinstance(v,dict) or len(v)!=64 or any(not isinstance(e,dict) or set(e)!={"primary","count","chain","money"} for e in v.values()):
        raise SystemExit(f"{label} inventory shape invalid")
    return v
source=read(sys.argv[1],"Source")
restored=read(sys.argv[2],"Restored")
if set(source)!=set(restored):
    raise SystemExit("Inventory table sets differ")
for table in sorted(source):
    for field in ("primary","count","chain","money"):
        if source[table][field]!=restored[table][field]:
            raise SystemExit(f"Restored inventory differs: {table}/{field}")
PY
# Separate disposable Native data-plane identity. The test proves its grant
# boundary, not that deployed Laravel uses this identity or that every writer
# has been globally fenced.
writer_password="$(openssl rand -hex 32)"
root_mysql -e "CREATE USER 'dea02d_native_writer'@'%' IDENTIFIED BY '$writer_password';"
writer_created=1
root_mysql -e "GRANT SELECT ON dea02d_restore_test.* TO 'dea02d_native_writer'@'%';"
for table in dea_native_players dea_native_runs dea_native_replays dea_native_recovery dea_native_calendars dea_native_seals dea_native_winners dea_native_coupons dea_native_receipts; do
    root_mysql -e "GRANT INSERT ON dea02d_restore_test.$table TO 'dea02d_native_writer'@'%';"
done
for table in dea_native_players dea_native_runs dea_native_recovery; do
    root_mysql -e "GRANT UPDATE ON dea02d_restore_test.$table TO 'dea02d_native_writer'@'%';"
done
writer_mysql() { MYSQL_PWD="$writer_password" mysql -h "$DB_HOST" -P "$DB_PORT" -u dea02d_native_writer dea02d_restore_test "$@"; }
verify_legacy_write_denials writer_mysql dea02d_restore_test
writer_mysql -e 'UPDATE dea_native_runs SET score=score WHERE 1=0;'
writer_mysql -e 'INSERT INTO dea_native_replays (tenant_id,run_id,transitions,digest) SELECT tenant_id,run_id,transitions,digest FROM dea_native_replays WHERE 1=0;'
if writer_mysql -e 'DELETE FROM dea_native_receipts WHERE 1=0;' >/dev/null 2>"$tmp/denied"; then exit 1; fi
grep -Eq 'ERROR 1142' "$tmp/denied"
mkdir -p docs/acceptance-lab
DB_DATABASE=dea02d_restore_test php tools/architecture/closure02d_rehearsal.php map < "$tmp/source.json" > "$tmp/mapping.json"
DB_USERNAME=dea02d_reader DB_PASSWORD="$reader_password" php tools/architecture/closure02d_rehearsal.php inventory > "$tmp/after.json"
cmp "$tmp/source.json" "$tmp/after.json"
# Publish only redacted aggregate fixture results, never dump/key/row identifiers.
php -r '$v=json_decode(file_get_contents($argv[1]),true,512,JSON_THROW_ON_ERROR);$v["readOnlyDeleteDeniedTables"]=64;$v["sourceReaderDeniedDmlChecks"]=192;$v["nativeWriterDeniedLegacyDmlChecks"]=192;$v["nativeReceiptDeleteDenied"]=true;$v["nativeWriterGrantProbePassed"]=true;$v["restoredSchemaEqual"]=true;$v["restoredInventoryEqual"]=true;$v["encryptedBackup"]=true;$v["backupTamperDetected"]=true;$v["globalWriteFreezeVerified"]=false;echo json_encode($v,JSON_THROW_ON_ERROR|JSON_PRETTY_PRINT).PHP_EOL;' "$tmp/mapping.json" > docs/acceptance-lab/closure02d-rehearsal.json
cat docs/acceptance-lab/closure02d-rehearsal.json
