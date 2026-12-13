#!/bin/bash
# Final step: puts the narration (and nothing else) under the silent render, and keeps a fully silent copy.
# No music, no sound effects: the trending sound is added by hand in the TikTok / YouTube app.
# usage: mux_voice.sh <silent video.mp4> <voice.mp3> <output name without .mp4>
set -e
V="$1"; A="$2"; O="$3"
ffmpeg -v error -y -i "$V" -i "$A" -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k -shortest "$O - narration only.mp4"
ffmpeg -v error -y -i "$V" -map 0:v:0 -c:v copy -an "$O - silent.mp4"
echo "made: $O - narration only.mp4 and $O - silent.mp4"
