# Narration with Kokoro (open-source, runs offline): one WAV per beat, ready for `node voice.mjs import`.
# usage: python3 kokoro_voice.py story.json voice/segments/audio [voice=am_michael] [speed=0.9]
# model files: put kokoro-v1.0.int8.onnx and voices-v1.0.bin next to this script (or set KOKORO_DIR)
import json, os, sys, soundfile as sf
from kokoro_onnx import Kokoro

story = json.load(open(sys.argv[1]))
out = sys.argv[2]
voice = sys.argv[3] if len(sys.argv) > 3 else "am_michael"
speed = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
D = os.environ.get("KOKORO_DIR", os.path.dirname(os.path.abspath(__file__)))
k = Kokoro(os.path.join(D, "kokoro-v1.0.int8.onnx"), os.path.join(D, "voices-v1.0.bin"))
for i, b in enumerate(story["beats"], 1):
    text = b.get("tts", b["line"]).replace('"', "")
    samples, sr = k.create(text, voice=voice, speed=speed, lang="en-gb" if voice.startswith("b") else "en-us")
    sf.write(f"{out}/{i:02d}.wav", samples, sr)
    print(i, round(len(samples) / sr, 2), text)
