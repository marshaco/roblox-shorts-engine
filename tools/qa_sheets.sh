#!/bin/bash
# Renders stills in batches of <=16 and keeps each batch's contact sheet as qa/sheet_<n>.jpg
# usage: qa_sheets.sh t1,t2,...   (run from the engine template dir)
mkdir -p qa; rm -f qa/sheet_*.jpg
IFS=',' read -ra T <<< "$1"
for ((i=0; i<${#T[@]}; i+=16)); do
  batch=$(IFS=','; echo "${T[*]:i:16}")
  timeout 300 node render.mjs stills "$batch" 2>&1 | grep -E "ISSUE|Error|FAIL|\[page\]"
  cp stills/sheet.jpg "qa/sheet_$((i/16)).jpg"
done
echo DONE
