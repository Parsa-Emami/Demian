#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
project="$PWD/DinoRun59.uproject"
location="${UE_ROOT:-$HOME/UnrealEngine-5.9.0}"
engine="$(realpath -m "$location")"
ems="${EMSDK:-$HOME/emsdk}"
pin=3eff67728f3af055923319b71972e86b39cc77bd
version="$engine/Engine/Build/Build.version"

verify_version() {
    if [[ ! -f "$version" ]]; then
        echo "Unreal 5.9 not found. Set UE_ROOT to a built installation." >&2
        return 2
    fi
    python3 - "$version" <<'PY'
import json,sys
with open(sys.argv[1], encoding='utf-8-sig') as f:
    version=json.load(f)
if (version['MajorVersion'],version['MinorVersion'])!=(5,9):
    raise SystemExit('UE_ROOT must point to an Unreal Engine 5.9 installation')
PY
}

install_web() {
    if [[ ! -x "$ems/emsdk" ]]; then
        git clone --depth=1 --branch 6.0.10 https://github.com/emscripten-core/emsdk.git "$ems"
        test "$(git -C "$ems" rev-parse HEAD)" = "a2b92777574c2feda07994cd4f1079a3dfc151f8"
    fi
    "$ems/emsdk" install 6.0.10
    "$ems/emsdk" activate 6.0.10
}

install_engine() {
    if [[ -x "$engine/Engine/Binaries/Linux/UnrealEditor" ]]; then
        verify_version
        return
    fi
    local parent="$engine"
    until [[ -d "$parent" ]]; do parent="$(dirname "$parent")"; done
    local kib
    kib=$(df -Pk "$parent" | awk 'END {print $4}')
    if [[ ! -f "$version" && "$kib" -lt 18874368 ]]; then
        echo "Insufficient space for source installation. $kib KiB available. Linux-specific dependencies and Engine/Content alone exceed 18 GiB, before compiling." >&2
        exit 2
    fi
    if [[ ! -d "$engine/.git" ]]; then
        git clone --depth=1 --branch 5.9.0-release https://github.com/UnrealEngine/UnrealEngine.git "$engine"
    fi
    test "$(git -C "$engine" rev-parse HEAD)" = "$pin"
    verify_version
    (
        cd "$engine"
        ./Setup.sh
        ./GenerateProjectFiles.sh
        ./Engine/Build/BatchFiles/Linux/Build.sh UnrealEditor Linux Development
    )
}

build_editor() {
    verify_version
    "$engine/Engine/Build/BatchFiles/Linux/Build.sh" DinoRun59Editor Linux Development -Project="$project" -WaitMutex
}

case "${1:-check}" in
    install-engine) install_engine; build_editor ;;
    install-web) install_web ;;
    install) install_web; install_engine; build_editor ;;
    check|compare)
        build_editor
        mkdir -p "$PWD/Saved/Automation"
        rm -f "$PWD/Saved/Automation/index.json"
        "$engine/Engine/Binaries/Linux/UnrealEditor" "$project" -unattended -NoSound -NullRHI -NoSplash -stdout \
          -ExecCmds="Automation RunTests Demian.DinoRun59" -TestExit="Automation Test Queue Empty" -ReportExportPath="$PWD/Saved/Automation"
        python3 - "$PWD/Saved/Automation/index.json" <<'PY'
import json,sys
with open(sys.argv[1], encoding='utf-8-sig') as file:
    report=json.load(file)
passed={test['fullTestPath'] for test in report['tests'] if test['state']=='Success'}
if report['failed'] or not {'Demian.DinoRun59.Replay','Demian.DinoRun59.Assets','Demian.DinoRun59.Combat2D'} <= passed:
    raise SystemExit('Missing or failing Unreal test')
PY
        if [[ "${1:-check}" == compare ]]; then
            UE_ROOT="$engine" node Tools/compare.mjs --editor
        fi
        ;;
    profile)
        build_editor
        marker=$(mktemp)
        trap 'rm -f "$marker"' EXIT
        "$engine/Engine/Binaries/Linux/UnrealEditor" "$project" -game -unattended -NoSound -NoSplash -stdout \
          -Combat2D -LanternBench -csvGpuStats -ExecCmds="t.MaxFPS 60" -ResX=1280 -ResY=720 -windowed
        python3 Tools/lantern_review.py profile "$PWD/Saved/Profiling/CSV" --after "$marker"
        ;;
    linux|web)
        verify_version
        platform=Linux
        if [[ "$1" == web ]]; then
            source "$ems/emsdk_env.sh"
            emcc --version | grep -F '6.0.10'
            platform=Wasm
        fi
        "$engine/Engine/Build/BatchFiles/RunUAT.sh" BuildCookRun -project="$project" -noP4 -unattended \
          -platform="$platform" -clientconfig=Development -build -cook -map=/Engine/Maps/Entry \
          -stage -pak -archive -archivedirectory="$PWD/Saved/Builds/$platform"
        ;;
    *) echo "Use install-engine, install-web, install, check, compare, profile, linux or web" >&2; exit 1 ;;
esac
