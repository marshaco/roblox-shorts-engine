#!/usr/bin/env bash
# Load an episode from the kit into the engine workspace (story.json, scenes, voice).
# Usage: tools/use_episode.sh episodes/000-benchmark      (run from the kit root)
set -euo pipefail
KIT="$(cd "$(dirname "$0")/.." && pwd)"; EP="$KIT/${1:?episode folder}"; ENG="$KIT/engine/roblox-shorts/template"
cp "$EP/story.json" "$ENG/story.json"
mkdir -p "$ENG/scenes" "$ENG/voice"; cp "$EP"/scenes/*.js "$ENG/scenes/"
if [ -d "$EP/voice" ]; then rm -f "$ENG"/voice/*.json "$ENG"/voice/*.mp3; cp "$EP"/voice/{voice.mp3,timing.json,mouth.json} "$ENG/voice/" 2>/dev/null || true; fi
echo "loaded $(basename "$EP") into the engine workspace"
