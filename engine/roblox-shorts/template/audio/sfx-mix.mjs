// Mixes the SFX plan onto the soundtrack in safe batches, peaking cleanly at -14 LUFS.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { ffmpegPath } from '../lib/ffmpeg.mjs'
const FF = await ffmpegPath().catch(() => 'ffmpeg')

const ROLE_DB = { impact: -2, transition: -8, soft: -10, kit: -13, subtle: -16 }
const SR = 44100

function decode(file) {
  const r = spawnSync(FF, ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 })
  if (r.status !== 0) throw new Error(`could not read ${path.basename(file)}`)
  return new Float32Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.length / 4))
}
const db = (x) => 20 * Math.log10(x + 1e-9)
function peakOf(x) { let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); return m }
function loudestAt(x) {
  const hop = 256; let best = 0, at = 0
  for (let i = 0; i + hop <= x.length; i += hop) {
    let s = 0; for (let k = i; k < i + hop; k++) s += x[k] * x[k]
    if (s > best) { best = s; at = i }
  }
  return at / SR
}
let PITCH = null
const canPitch = () => (PITCH ??= (spawnSync(FF, ['-hide_banner', '-filters']).stdout?.toString() ?? '').includes('rubberband'))

function mixBatch(base, ref, batch, outFile, normalize) {
  const inputs = ['-i', base], filters = []
  batch.forEach((s, i) => {
    const x = decode(s.file)
    const gain = ref + (ROLE_DB[s.role] ?? -10) + (s.offset ?? 0) - db(peakOf(x))
    const delay = Math.round(Math.max(0, s.at - loudestAt(x)) * 1000)
    const pitch = s.pitch && canPitch() ? `rubberband=pitch=${(2 ** (s.pitch / 12)).toFixed(4)},` : ''
    inputs.push('-i', s.file)
    filters.push(`[${i + 1}:a]aformat=sample_rates=${SR}:channel_layouts=stereo,${pitch}volume=${gain.toFixed(1)}dB,adelay=${delay}|${delay}[s${i}]`)
  })
  const tail = normalize ? ',alimiter=limit=0.89,loudnorm=I=-14:TP=-1.5:LRA=11' : ''
  const mix = `[0:a]aformat=sample_rates=${SR}:channel_layouts=stereo[b];` + (filters.length ? filters.join(';') + ';' : '') + `[b]${batch.map((_, i) => `[s${i}]`).join('')}amix=inputs=${batch.length + 1}:normalize=0:duration=first${tail}[a]`
  const r = spawnSync(FF, ['-v', 'error', '-y', ...inputs, '-filter_complex', mix, '-map', '[a]', '-ar', String(SR), outFile], { maxBuffer: 1 << 26 })
  if (r.status !== 0) throw new Error('sfx mix failed: ' + (r.stderr?.toString().slice(-300) ?? ''))
}

export function mixSfx(base, voiceFile, plan, outWav) {
  let ref = db(peakOf(decode(voiceFile ?? base)))
  if (!isFinite(ref) || ref < -60) ref = db(peakOf(decode(base)))
  const CHUNK = 35
  if (plan.length <= CHUNK) {
    mixBatch(base, ref, plan, outWav, true)
    return outWav
  }
  let cur = base
  const tmps = []
  for (let i = 0; i < plan.length; i += CHUNK) {
    const last = i + CHUNK >= plan.length
    const dst = last ? outWav : outWav.replace(/\.wav$/, `.b${i}.wav`)
    if (!last) tmps.push(dst)
    mixBatch(cur, ref, plan.slice(i, i + CHUNK), dst, last)
    cur = dst
  }
  for (const f of tmps) fs.rmSync(f, { force: true })
  return outWav
}
