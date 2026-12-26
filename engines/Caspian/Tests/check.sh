#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p Saved/Tests
core=Source/DinoRun59/Private/Run
flags=(-std=c++20 -ffp-contract=off -Wall -Wextra -Werror -I"$core")
"${CXX:-g++}" "${flags[@]}" -O2 "$core"/{Course,Simulation}.cpp Tests/Trace.cpp -o Saved/Tests/trace
node Tests/parity.mjs "$PWD/Saved/Tests/trace" > Saved/Tests/parity.json
"${CXX:-g++}" "${flags[@]}" -O1 -g -fsanitize=address,undefined -fno-omit-frame-pointer -fno-sanitize-recover=all "$core"/*.cpp Tests/Controls.cpp -o Saved/Tests/controls
Saved/Tests/controls

node Tests/lantern.mjs
