#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
dest="${1:-Saved/Preview}"
mkdir -p "$dest"
core="Source/DinoRun59/Private/Run"
em++ -std=c++20 -ffp-contract=off -fno-exceptions -O3 -Wall -Wextra -Werror -I"$core" "$core"/*.cpp Preview/Bridge.cpp --no-entry -sMODULARIZE=1 -sEXPORT_NAME=Caspian -sENVIRONMENT=web -sSINGLE_FILE=1 -sEXPORTED_RUNTIME_METHODS=HEAPU32,HEAPF32 -o "$dest/engine.js"
node Preview/pack.mjs "$dest"
