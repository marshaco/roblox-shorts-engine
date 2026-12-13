#!/usr/bin/env bash
# Voice comparison: ONE paid generation per voice (about 220 characters each), then every speed made locally with a
# tape-style speed-up (pitch rises with speed), so 4 speeds cost the same as 1.
# Usage (kit root): tools/voice_compare.sh "Name=<voice-id>"
# Kokoro/free voices: free:en-US-GuyNeural (no cost).   Output: voice-samples/<name>_<speed>x.mp3
set -euo pipefail
KIT="$(cd "$(dirname "$0")/.." && pwd)"; ENG="$KIT/engine/roblox-shorts/template"; OUT="$KIT/voice-samples"; mkdir -p "$OUT"
TEXT="${VOICE_TEXT:-In this town, everyone has a wanted level floating above their head. Most people have zero stars. My neighbour has had two for about six years, because he refuses to pay for parking.}"
cd "$ENG"
for pair in "$@"; do
  name="${pair%%=*}"; id="${pair#*=}"; slug="$(echo "$name" | tr ' ' '-' | tr 'A-Z' 'a-z')"; prov=elevenlabs
  case "$id" in free:*) prov=free; id="${id#free:}";; esac
  [ -f "$OUT/${slug}_1.0x.mp3" ] || node voice.mjs sample --provider "$prov" --voice "$id" --text "$TEXT" --out "$OUT/${slug}_1.0x.mp3"
  for k in 1.2 1.3 1.4; do
    ffmpeg -v error -y -i "$OUT/${slug}_1.0x.mp3" -f s16le -ac 1 -ar 44100 "$OUT/.raw"
    ffmpeg -v error -y -f s16le -ar "$(python -c "print(round(44100*$k))")" -ac 1 -i "$OUT/.raw" -ar 44100 -c:a libmp3lame -q:a 2 "$OUT/${slug}_${k}x.mp3"
  done; rm -f "$OUT/.raw"; echo "$name: done"
done
echo "chars per voice: ${#TEXT}"; ls "$OUT"
