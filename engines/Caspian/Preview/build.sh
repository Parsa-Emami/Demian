#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
dest="${1:-Saved/Preview}"
mkdir -p "$dest"
core=Source/DinoRun59/Private/Run
em++ -std=c++20 -Oz -flto -ffp-contract=off -fno-exceptions -fno-rtti -Wall -Wextra -Werror -I"$core" \
    "$core"/*.cpp Preview/Bridge.cpp --no-entry -sSTANDALONE_WASM=1 -sMALLOC=emmalloc \
    -sFILESYSTEM=0 -sINITIAL_MEMORY=4194304 -o "$dest/play.wasm"
node Preview/pack.mjs "$dest"
