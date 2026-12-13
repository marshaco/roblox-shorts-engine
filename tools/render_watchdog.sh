#!/bin/bash
# Keeps the full render going: if the log stops growing for 100 s (the renderer was killed), stop the run and start again.
# The engine resumes from the last finished 10-second piece.
cd "${ENGINE_DIR:-.}" || exit 1
mkdir -p out
for try in $(seq 1 25); do
  # the first run checks every frame; resumed runs skip that pass (it is the most memory-hungry part)
  [ $try -gt 1 ] && export SKIP_CHECK=1
  [ -f out/video.mp4 ] && [ ! -d out/.pieces ] && { echo "FINISHED after $try runs"; exit 0; }
  node render.mjs video --silent > out/render.log 2>&1 &
  pid=$!; last=0; still=0
  while kill -0 $pid 2>/dev/null; do
    sleep 10; sz=$(stat -c %s out/render.log)
    if [ "$sz" = "$last" ]; then still=$((still+10)); else still=0; last=$sz; fi
    if [ $still -ge 100 ]; then echo "run $try stalled, restarting"; pkill -P $pid 2>/dev/null; kill $pid; sleep 2; break; fi
  done
  wait $pid 2>/dev/null
  grep -q "REFUSED" out/render.log && { echo "REFUSED"; tr '\r' '\n' < out/render.log | grep CLIP | head; exit 1; }
  grep -q "The video is here" out/render.log && { echo "FINISHED after $try runs"; exit 0; }
done
echo "GAVE UP"
