// Sound effects planner (Phase G):
// Removes repetitive cut-tick spam on normal cuts and resolves both static WAVs in sfx-kit/
// and synthesized foley from sfx.mjs (boing, splat, glass_break, car_skid, power_down, clock_tick, etc.).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { rng, wav } from './dsp.mjs'
import { SFX } from './sfx.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const KIT = path.join(HERE, 'sfx-kit')
const GEN_CACHE = path.join(HERE, '.sfx-cache')

export const SOUNDS = {
  whoosh: ['whoosh-1.wav', 'transition'], whoosh2: ['whoosh-2.wav', 'transition'], swoosh: ['whoosh-3.wav', 'transition'],
  click: ['click.wav', 'kit'], pop: ['pop.wav', 'soft'], ting: ['ting.wav', 'soft'],
  camera: ['camera.wav', 'impact'], snap: ['snap.wav', 'impact'], break: ['break.wav', 'impact'], hit: ['hit.wav', 'impact'], drop: ['drop.wav', 'subtle'],
  // Synthesized foley mapped cleanly to sfx.mjs generators
  boom: ['@boom', 'impact'], thud: ['@thud', 'impact'], sparkle: ['@sparkle', 'soft'], splash: ['@splash', 'transition'],
  crowd_cheer: ['@crowd_cheer', 'transition'], heartbeat: ['@heartbeat', 'soft'], door: ['@door', 'soft'],
  footstep: ['@footstep', 'subtle'], alarm: ['@alarm', 'impact'], paper: ['@paper', 'subtle'], bubble: ['@bubble', 'soft'],
  boing: ['@boing', 'impact'], splat: ['@splat', 'impact'], slot_ding: ['@slot_ding', 'soft'],
  glass_break: ['@glass_break', 'impact'], car_skid: ['@car_skid', 'transition'],
  power_down: ['@power_down', 'transition'], clock_tick: ['@clock_tick', 'subtle'],
  plasma: ['@plasma', 'impact'], shield_clang: ['@shield_clang', 'impact'],
  explosion: ['@explosion', 'impact'], punch: ['@punch', 'impact'], portal: ['@portal', 'transition'],
  beep: ['@beep', 'soft'], engine: ['@engine', 'subtle'], ding: ['@ding', 'soft'], crowd: ['@crowd_cheer', 'soft'], tick: ['@tick', 'subtle'],
}
const RANK = { impact: 4, transition: 3, soft: 2, kit: 1.5, subtle: 1 }

function resolveFile(spec) {
  if (!spec.startsWith('@')) return path.join(KIT, spec)
  const name = spec.slice(1)
  fs.mkdirSync(GEN_CACHE, { recursive: true })
  const out = path.join(GEN_CACHE, `${name}.wav`)
  if (!fs.existsSync(out) && SFX[name]) {
    const raw = SFX[name].make(rng(name.length * 97 + 13))
    const mono = Array.isArray(raw) ? raw : [raw, raw]
    fs.writeFileSync(out, wav(mono))
  }
  return out
}

export function planSfx(events, { placeJump = 40 } = {}) {
  const first = new Map(); for (const e of events) if (!first.has(e.key)) first.set(e.key, e)
  const ev = [...first.values()].sort((a, b) => a.at - b.at), out = []
  const add = (what, at, name, extra = {}) => {
    const entry = SOUNDS[name]; if (!entry) return
    const [spec, role] = entry
    out.push({ what, at: +Math.max(0, at).toFixed(3), file: resolveFile(spec), role, ...extra })
  }
  let prevCam = null, wn = 0, sn = 0
  const whooshes = ['whoosh', 'whoosh2', 'swoosh']
  const slams = [['camera', 0], ['camera', 2], ['break', 0], ['camera', -2], ['snap', 0], ['break', -2]]
  for (const e of ev) {
    if (e.kind === 'shot') {
      if (prevCam && e.cam && Math.hypot(e.cam[0] - prevCam[0], e.cam[1] - prevCam[1], e.cam[2] - prevCam[2]) > placeJump) {
        add(`new place (${e.key})`, e.at, whooshes[wn++ % 3])
      }
      if (e.cam) prevCam = e.cam
    } else if (e.kind === 'big') {
      const [f, pitch] = slams[sn % slams.length]
      add(`big "${e.text}"`, e.at + 0.06, f, { pitch, offset: -2 - Math.min(sn, 3) }); sn++
    } else if (e.kind === 'pop') {
      add(`${e.name} pops in`, e.at + 0.04, 'click', { offset: -4 })
    } else if (e.kind === 'sfx' && SOUNDS[e.name]) {
      add(e.what ?? e.name, e.at, e.name, { offset: e.gain ?? 0, pitch: e.pitch ?? 0 })
    }
  }
  out.sort((a, b) => a.at - b.at)
  const kept = []
  for (const s of out) {
    const p = kept[kept.length - 1]
    if (p && s.at - p.at < 0.16) { if (RANK[s.role] > RANK[p.role]) kept[kept.length - 1] = s }
    else kept.push(s)
  }
  return kept
}

export function savePlan(root, plan) {
  fs.mkdirSync(path.join(root, 'out'), { recursive: true })
  fs.writeFileSync(path.join(root, 'out', 'sfx-plan.json'), JSON.stringify({ events: plan.map((s) => ({ ...s, file: path.basename(s.file) })) }, null, 1))
}
