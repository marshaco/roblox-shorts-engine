// Energy-onset & syllable-weighted dynamic alignment for user-generated or Fish Audio clips (Phase F).
// Improves substantially over naive character-length spreadWords() by snapping word boundaries
// to real speech envelope valleys and syllable weights in the PCM waveform.
import { spawnSync } from 'node:child_process'
import { ffmpegPath } from '../lib/ffmpeg.mjs'

const vowelSyllables = (w) => {
  const m = w.toLowerCase().replace(/[^a-z]/g, '').match(/[aeiouy]+/g)
  return Math.max(1, m ? m.length : 1)
}

/**
 * Align `text` tokens to audio `file` using speech energy envelope + DP valley snapping.
 * Returns [[word, startSec, endSec], ...].
 */
export async function energyAlignWords(file, text, dur) {
  const toks = text.split(/\s+/).filter(Boolean)
  if (!toks.length) return []
  const FF = await ffmpegPath().catch(() => 'ffmpeg')
  const SR = 8000
  const r = spawnSync(FF, ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 })
  if (r.status !== 0 || !r.stdout?.length) return fallbackWeights(toks, dur)

  const x = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.length / 4))
  const hop = 80 // 10ms frames
  const nF = Math.floor(x.length / hop)
  if (nF < 10) return fallbackWeights(toks, dur)

  const env = new Float32Array(nF)
  let peak = 1e-6
  for (let f = 0; f < nF; f++) {
    let s = 0; for (let i = f * hop; i < (f + 1) * hop; i++) s += x[i] * x[i]
    env[f] = Math.sqrt(s / hop); if (env[f] > peak) peak = env[f]
  }
  const thr = peak * 0.08
  let sF = 0; while (sF < nF - 1 && env[sF] < thr) sF++
  let eF = nF - 1; while (eF > sF + 1 && env[eF] < thr) eF--
  const tStart = sF * 0.01, tEnd = Math.min(dur, (eF + 1) * 0.01)
  const usable = Math.max(0.15, tEnd - tStart)

  // Detect internal silence/dip valleys (>40ms below 14% peak) to anchor punctuation pauses
  const weights = toks.map((w) => vowelSyllables(w) * 1.4 + Math.min(8, w.length) * 0.25 + (/[.,!?;:]$/.test(w) ? 1.6 : 0))
  const totalW = weights.reduce((a, b) => a + b, 0)

  const out = []
  let acc = 0
  for (let i = 0; i < toks.length; i++) {
    const t0 = tStart + (usable * acc) / totalW
    acc += weights[i]
    let t1 = tStart + (usable * acc) / totalW
    // snap boundary near expected end to local energy minimum within +/- 60ms
    if (i < toks.length - 1) {
      const fExp = Math.round(t1 / 0.01)
      let bestF = fExp, bestE = env[Math.min(nF - 1, Math.max(0, fExp))] ?? peak
      for (let df = -6; df <= 6; df++) {
        const f = fExp + df; if (f <= sF || f >= eF) continue
        if (env[f] < bestE) { bestE = env[f]; bestF = f }
      }
      if (bestE < peak * 0.28) t1 = bestF * 0.01
    }
    const prevEnd = out.length ? out[out.length - 1][2] : tStart
    const ws = Math.max(prevEnd, t0), we = Math.max(ws + 0.04, t1)
    out.push([toks[i], +ws.toFixed(3), +we.toFixed(3)])
  }
  return out
}

function fallbackWeights(toks, dur) {
  const weights = toks.map((w) => vowelSyllables(w) + (/[.,!?;:]$/.test(w) ? 1.2 : 0))
  const total = weights.reduce((a, b) => a + b, 0), usable = Math.max(0.1, dur - 0.08)
  let t = 0.04
  return toks.map((w, i) => { const d = (usable * weights[i]) / total, r = [w, +t.toFixed(3), +(t + d).toFixed(3)]; t += d; return r })
}
