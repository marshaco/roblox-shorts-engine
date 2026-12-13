#!/usr/bin/env bash
# Copy the engine workspace's finished voice (voice.mp3, timing.json, mouth.json) back into an episode folder.
set -euo pipefail
KIT="$(cd "$(dirname "$0")/.." && pwd)"; EP="$KIT/${1:?episode folder}"; ENG="$KIT/engine/roblox-shorts/template"
mkdir -p "$EP/voice"; cp "$ENG"/voice/{voice.mp3,timing.json,mouth.json} "$EP/voice/"; echo "saved voice to $EP/voice"
