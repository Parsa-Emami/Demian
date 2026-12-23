#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
core=Source/DinoRun59/Private/Run
dest="${1:-Saved/scene.wasm}"
mkdir -p "$(dirname "$dest")"
em++ -std=c++20 -Oz -flto -ffp-contract=off -fno-exceptions -fno-rtti -Wall -Wextra -Werror -I"$core" \
    "$core/Canvas.cpp" Browser/Scene.cpp --no-entry -sSTANDALONE_WASM=1 -sMALLOC=emmalloc \
    -sFILESYSTEM=0 -sINITIAL_MEMORY=2097152 -o "$dest"
