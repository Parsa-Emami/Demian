#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$root"
out="$root/docs/showcase/walkthrough.mp4"
scene=$(mktemp -d)
trap 'rm -rf -- "$scene"' EXIT
fmt='scale=1280:720:force_original_aspect_ratio=decrease:flags=lanczos,pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=0x17121b,setsar=1'
main=demian/docs/cafe-walkthrough/desktop-main.png
map=demian/docs/cafe-walkthrough/phone-390-map.png
mobile=demian/docs/cafe-walkthrough/phone-390-main.png
combat=demian/docs/combat-universe/acceptance/evidence/desktop-match.webm
clip() { local file="$1" duration="$2" kind="$3" target="$4"; shift 4;
  local -a input=()
  if [[ "$kind" == still ]]; then input=(-loop 1 -framerate 25); fi
  ffmpeg -hide_banner -loglevel error -y "${input[@]}" -i "$file" -t "$duration" -vf "$fmt" -an -r 25 -c:v libx264 -threads 2 -preset fast -crf 22 -pix_fmt yuv420p "$scene/$target.mp4"
}
clip "$main" 8 still 01
clip "$main" 12 still 02
clip "$map" 10 still 03
clip "$combat" 12 video 04
clip "$mobile" 10 still 05
clip "$main" 8 still 06
for id in 01 02 03 04 05 06; do printf "file '%s.mp4'\n" "$id"; done > "$scene/list.txt"
# The timestamps and English text also appear in the accessible page transcript.
ffmpeg -hide_banner -loglevel error -y -f concat -safe 1 -i "$scene/list.txt" -vf 'subtitles=docs/showcase/walkthrough.ass' -an -c:v libx264 -threads 2 -preset fast -crf 21 -pix_fmt yuv420p -movflags +faststart "$scene/final.mp4"
length=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$scene/final.mp4")
awk -v duration="$length" 'BEGIN {exit !(duration >= 59.96 && duration <= 60.04)}'
mv -- "$scene/final.mp4" "$out"
printf 'Rendered %s (%s seconds)\n' "$out" "$length"
