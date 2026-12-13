# Pads the end of voice.mp3 and timing.json so the last shot can hold after the final line.
import json, os, shutil, subprocess, sys
FF = shutil.which('ffmpeg') or os.path.join(os.path.dirname(__file__), '..', 'engine', 'roblox-shorts', 'template', 'node_modules', 'ffmpeg-static', 'ffmpeg.exe')
vdir, extra = sys.argv[1], float(sys.argv[2])
t = json.load(open(f"{vdir}/timing.json"))
subprocess.run([FF, "-v", "error", "-y", "-i", f"{vdir}/voice.mp3", "-af", f"apad=pad_dur={extra}",
                "-c:a", "libmp3lame", "-q:a", "2", f"{vdir}/voice_padded.mp3"], check=True)
os.replace(f"{vdir}/voice_padded.mp3", f"{vdir}/voice.mp3")
t["duration"] = round(t["duration"] + extra, 3)
json.dump(t, open(f"{vdir}/timing.json", "w"), indent=1)
print("duration", t["duration"])
