#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
if [[ "$#" -ne 4 ]]; then
    echo 'Usage: fetch_offsite_backup.sh PINNED_SSH_ALIAS REMOTE_ARCHIVE PRIVATE_DIR EXPECTED_SHA256' >&2
    exit 2
fi
alias_name="$1"; remote_file="$2"; out="$3"; expected="$4"
[[ "$alias_name" =~ ^[a-zA-Z0-9][a-zA-Z0-9_-]*$ && "$expected" =~ ^[a-f0-9]{64}$ ]] || exit 2
[[ "$remote_file" =~ ^/home/[A-Za-z0-9_/-]+/demian-[A-Za-z0-9_-]+-[0-9]{8}T[0-9]{6}Z\.sql\.gz\.age$ ]] || exit 2
[[ "$remote_file" != */public_html/* && "$remote_file" != */public/* ]] || exit 2
[[ -d "$out" && ! -L "$out" && "$(stat -c '%a' "$out")" == 700 ]] || exit 2
out="$(realpath -e -- "$out")"
name="${remote_file##*/}"
partial="$(mktemp -d "$out/.demian-transfer.XXXXXXXX")"
trap 'rm -rf -- "$partial"' EXIT
scp -q -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=15 \
    "$alias_name:$remote_file" "$partial/$name"
actual="$(sha256sum -- "$partial/$name")"
if [[ "${actual%% *}" != "$expected" ]]; then
    echo 'Encrypted archive digest mismatch. Nothing was published.' >&2
    exit 1
fi
chmod 600 -- "$partial/$name"
ln -- "$partial/$name" "$out/$name"
printf '{"schema":1,"kind":"encrypted-offsite-copy","archive":"%s","sha256":"%s","copiedAt":"%s"}\n' \
    "$name" "$expected" "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
