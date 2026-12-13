#!/usr/bin/env bash
# Only when Colin asks for a track by name and supplies the file: lays it under a delivered final.
#   tools/add_music.sh "<episode name>" "<path to music file>" [gain]
# Writes "<name> - with music.mp4" beside "<name> - final.mp4" (which is left untouched).
# Colin's approved mix (2026-12-11): the music loops to the full length, sits ~10 LU under the narration
# (gain 0.56 for a track around -19 dB mean), ducks only lightly under speech (2-3 dB), fades out over the last 2.5 s.
set -euo pipefail
KIT="$(cd "$(dirname "$0")/.." && pwd)"; ENG="$KIT/engine/roblox-shorts/template"
command -v ffmpeg >/dev/null || ffmpeg() { "$ENG/node_modules/ffmpeg-static/ffmpeg.exe" "$@"; }
NAME="$1"; MUSIC="$2"; GAIN="${3:-0.56}"; DIR="$KIT/queue/$NAME"
IN="$DIR/$NAME - final.mp4"; OUT="$DIR/$NAME - with music.mp4"
[ -f "$IN" ] || { echo "no final: $IN"; exit 1; }
DUR=$( (ffmpeg -i "$IN" 2>&1 || true) | sed -n 's/.*Duration: \([0-9:.]*\).*/\1/p' | awk -F: '{ print $1*3600 + $2*60 + $3 }')
FADE=$(awk -v d="$DUR" 'BEGIN { print d - 2.5 }')
ffmpeg -v error -y -i "$IN" -stream_loop -1 -i "$MUSIC" -filter_complex \
  "[1:a]aresample=44100,volume=$GAIN,atrim=0:$DUR,afade=t=out:st=$FADE:d=2.5[m];[0:a]asplit=2[v][key];[m][key]sidechaincompress=threshold=0.1:ratio=2:attack=30:release=500[md];[v][md]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[a]" \
  -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k -movflags +faststart "$OUT"
echo "$OUT"
ffmpeg -nostats -i "$IN" -stream_loop -1 -i "$MUSIC" -filter_complex "[1:a]aresample=44100,volume=$GAIN,atrim=0:$DUR[m];[m][0:a]sidechaincompress=threshold=0.1:ratio=2:attack=30:release=500,ebur128=framelog=quiet[o]" -map "[o]" -f null - 2>&1 | grep -E "I:.*LUFS" | tail -1 | sed 's/^ */music under voice: /'
ffmpeg -nostats -i "$IN" -af ebur128=framelog=quiet -f null - 2>&1 | grep -E "I:.*LUFS" | tail -1 | sed 's/^ */voice + sfx:       /'
echo "aim: music ~10 LU below the voice (8-12 is the sensible range); adjust the gain argument"
