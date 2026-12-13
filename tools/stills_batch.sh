#!/bin/bash
# Renders stills in small batches (a long run can stall in software GL) and collects them in qa/
# usage: stills_batch.sh t1,t2,t3,...
cd "${ENGINE_DIR:-.}" || exit 1
mkdir -p qa
IFS=',' read -ra T <<< "$1"
for ((i=0; i<${#T[@]}; i+=20)); do
  batch=$(IFS=','; echo "${T[*]:i:20}")
  timeout 240 node render.mjs stills "$batch" 2>&1 | grep -E "ISSUE|MOVED|\[page\]|FAIL"
  cp stills/t*.jpg qa/ 2>/dev/null
done
echo DONE
