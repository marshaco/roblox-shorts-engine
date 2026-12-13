// Objective numbers for narration samples (pace, pauses, pitch), since a script can't listen.
// Usage: node tools/voice_stats.mjs <words> file.mp3 ...
import { spawnSync } from 'node:child_process'
const [words, ...files] = process.argv.slice(2), SR = 16000
for (const f of files) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 })
  const x = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.length >> 2), hop = 160, win = 640
  const rms = []; for (let i = 0; i + win < x.length; i += hop) { let a = 0; for (let j = 0; j < win; j++) a += x[i + j] ** 2; rms.push(Math.sqrt(a / win)) }
  const peak = Math.max(...rms), on = rms.map((v) => v > peak * 0.06)
  const first = on.indexOf(true), last = on.lastIndexOf(true), span = ((last - first) * hop) / SR
  let pauses = 0, run = 0; for (let i = first; i <= last; i++) { if (!on[i]) run++; else { if (run * hop / SR > 0.18) pauses++; run = 0 } }
  const f0 = []
  for (let k = first; k <= last; k++) { if (!on[k] || rms[k] < peak * 0.15) continue
    const s = k * hop; let best = 0, lag0 = 0; const e0 = (() => { let a = 0; for (let j = 0; j < win; j++) a += x[s + j] ** 2; return a })()
    for (let lag = Math.floor(SR / 400); lag <= Math.floor(SR / 70); lag++) { let c = 0; for (let j = 0; j < win - lag; j++) c += x[s + j] * x[s + j + lag]; c /= e0; if (c > best) { best = c; lag0 = lag } }
    if (best > 0.5) f0.push(SR / lag0) }
  f0.sort((a, b) => a - b); const med = f0[f0.length >> 1], st = f0.map((v) => 12 * Math.log2(v / med)), sd = Math.sqrt(st.reduce((a, b) => a + b * b, 0) / st.length)
  console.log(`${f.padEnd(34)} speech ${span.toFixed(2)}s  ${Math.round(words / span * 60)} wpm  pauses ${pauses}  pitch median ${Math.round(med)} Hz  pitch movement ${sd.toFixed(1)} st`)
}
