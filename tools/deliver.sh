#!/usr/bin/env bash
# After a silent render: build the sound and write the three deliverables.
#   <name> - final.mp4           narration + SFX + ambience (no music)
#   <name> - narration only.mp4  narration alone
#   <name> - silent.mp4          no audio
# Usage (from the kit root): tools/deliver.sh "<name>" [outdir]     outdir defaults to queue/<name>
# FINAL_ONLY=1 tools/deliver.sh "<name>"   writes only the final file (narration + SFX)
set -euo pipefail
KIT="$(cd "$(dirname "$0")/.." && pwd)"; ENG="$KIT/engine/roblox-shorts/template"; NAME="${1:?name}"; OUT="${2:-$KIT/queue/$NAME}"
mkdir -p "$OUT"; cd "$ENG"
command -v ffmpeg >/dev/null || ffmpeg() { "$ENG/node_modules/ffmpeg-static/ffmpeg.exe" "$@"; }
node "$KIT/tools/mix_audio.mjs"
V=out/video.mp4; [ -f "$V" ] || { echo "no out/video.mp4: render first"; exit 1; }
ffmpeg -v error -y -i "$V" -i out/final.wav -map 0:v -map 1:a -c:v copy -af apad -c:a aac -b:a 192k -shortest -movflags +faststart "$OUT/$NAME - final.mp4"
[ -n "${FINAL_ONLY:-}" ] || ffmpeg -v error -y -i "$V" -i voice/voice.mp3 -map 0:v -map 1:a -c:v copy -af apad -c:a aac -b:a 192k -shortest -movflags +faststart "$OUT/$NAME - narration only.mp4"
[ -n "${FINAL_ONLY:-}" ] || ffmpeg -v error -y -i "$V" -c copy -an -movflags +faststart "$OUT/$NAME - silent.mp4"
ffmpeg -v error -i "$OUT/$NAME - final.mp4" -af ebur128 -f null - 2>&1 | grep -E "^\s+I:" | tail -1 | sed 's/^/loudness (final): /' || true
ls -la "$OUT"
