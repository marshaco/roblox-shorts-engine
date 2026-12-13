// Unified reference overlays (Phase H):
//   - Reference-preset subtitles ('deadzone_caps', 'story_highlight', 'comic_clean', 'legacy')
//   - Floating character nameplates (d.nameTag)
//   - HUD progress counters (d.hudCounter)
//   - Comic SFX popups (d.comicCallout)
//   - Interactive Part 1 Poll End Cards (d.pollCard)
import { T, cl } from './core.js'

const PRESETS = {
  // In This Town house style: short natural phrases (split at punctuation and at real pauses in the voice), sentence case,
  // white with a dark outline, one restrained highlight colour for key words, no pop.
  itt: { words: 2, y: 0.60, caseMode: 'keep', sizeRatio: 0.066, strokeRatio: 0.15, activeColor: null, keyColors: ['#ffd84a'], pop: false, gapBreak: 0.24 },
  deadzone_caps: { words: 2, y: 0.68, caseMode: 'upper', sizeRatio: 0.078, strokeRatio: 0.16, activeColor: null, keyColors: ['#ffd21f', '#ff9f1c', '#4ecbff', '#ff4a3d'], pop: true },
  story_highlight: { words: 3, y: 0.60, caseMode: 'keep', sizeRatio: 0.068, strokeRatio: 0.14, activeColor: '#ffd21f', keyColors: ['#ff9f1c', '#4ecbff', '#3fd04b', '#ff4a3d'], pop: true },
  comic_clean: { words: 2, y: 0.62, caseMode: 'keep', sizeRatio: 0.072, strokeRatio: 0.17, activeColor: null, keyColors: ['#ffd21f', '#ff4a3d'], pop: true },
  legacy: { words: 2, y: 0.66, caseMode: 'lower', sizeRatio: 0.077, strokeRatio: 0.14, activeColor: null, keyColors: ['#ffd21f'], pop: false },
}

const WEAK = new Set(['a', 'an', 'the', 'my', 'his', 'her', 'their', 'our', 'your', 'its', 'to', 'of', 'in', 'on', 'at', 'for', 'with', 'and', 'but', 'or', 'is', 'was', 'has', 'had', 'have', 'i', "i'm", 'he', 'she', 'they', 'we', 'you', 'it', 'that', 'this', 'every', 'some', 'no', 'just', 'so', 'be', 'been', 'are', 'were', 'about', 'from', 'by', 'into', 'than'])
export function drawReferenceCaptions(env) {
  const { ctx, W, H, raw, words, story, state } = env
  if (!words?.length || state?.pollCard) return

  const cs = story.caption ?? {}
  const P = PRESETS[cs.preset ?? 'deadzone_caps'] ?? PRESETS.deadzone_caps
  const per = cs.words ?? P.words
  const cy = cs.y ?? P.y
  const cols = cs.keyColors ?? P.keyColors
  const caseMode = cs.caseMode ?? (cs.keyCase === 'upper' ? 'upper' : P.caseMode)
  const activeCol = cs.activeColor !== undefined ? cs.activeColor : P.activeColor
  const size = Math.round(Math.min(W, H) * (cs.sizeRatio ?? P.sizeRatio))
  const lw = Math.round(size * (cs.strokeRatio ?? P.strokeRatio))

  const keys = new Set([...(story.keys ?? []), ...(story.captionKeys ?? [])].map((w) => w.toLowerCase()))
  const bare = (w) => w.toLowerCase().replace(/[^a-z0-9']/g, '')

  const chunks = []
  let cur = []
  const gap = cs.gapBreak ?? P.gapBreak ?? 0
  for (const [i, w] of words.entries()) {
    cur.push(w)
    const nx = words[i + 1], paused = gap && nx && nx.start - w.end > gap
    const weak = gap && cur.length < per + 2 && WEAK.has(w.word.toLowerCase().replace(/[^a-z']/g, ''))   // never end a phrase on "a", "the", "their"...
    const long = gap && cur.map((x) => x.word).join(' ').length >= 22 && !weak
    if ((cur.length >= per && !weak) || long || /[.,!?";:]$/.test(w.word) || paused) { chunks.push(cur); cur = [] }
  }
  if (cur.length) chunks.push(cur)

  let cIdx = 0
  for (let i = 0; i < chunks.length; i++) if (raw >= chunks[i][0].start - 0.05) cIdx = i
  const chunk = chunks[cIdx]
  if (!chunk) return

  const chunkAge = Math.max(0, raw - (chunk[0].start - 0.05))
  const popScale = (cs.pop ?? P.pop) ? (chunkAge < 0.08 ? 0.86 + 0.2 * Math.sin((chunkAge / 0.08) * Math.PI * 0.6) : 1.0) : 1.0

  const parts = chunk.map((w, i) => {
    const cleanW = cs.punct ? w.word : w.word.replace(/["]/g, '')
    const isKey = keys.has(bare(w.word))
    const next = chunk[i + 1]
    const isActive = raw >= w.start && raw < (next ? next.start : w.end + 0.25)
    let txt = cleanW
    if (caseMode === 'upper' || (isKey && cs.keyCase === 'upper')) txt = txt.toUpperCase()
    else if (caseMode === 'lower') txt = txt.toLowerCase()
    return { text: txt, isKey, isActive }
  })

  const kc = cols[((env.index ?? 0) * 3 + cIdx) % cols.length]
  ctx.save()
  ctx.translate(W * (cs.x ?? 0.5), H * cy)
  ctx.scale(popScale, popScale)
  ctx.font = `800 ${size}px Montserrat, "Arial Black", sans-serif`
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'

  let sp = ctx.measureText(' ').width
  let ws = parts.map((p) => ctx.measureText(p.text).width)
  { const tot = ws.reduce((a, b) => a + b, 0) + sp * (parts.length - 1), fit = W * (cs.maxWidth ?? 0.86) / tot   // shrink a long phrase to fit inside the safe margins
    if (fit < 1) { ctx.scale(fit, fit) } }
  let x = -(ws.reduce((a, b) => a + b, 0) + sp * (parts.length - 1)) / 2

  parts.forEach((p, i) => {
    ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = size * 0.18; ctx.shadowOffsetY = size * 0.05
    ctx.strokeStyle = '#08080a'; ctx.lineWidth = lw
    ctx.strokeText(p.text, x, 0)
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0
    ctx.fillStyle = p.isKey ? kc : (p.isActive && activeCol ? activeCol : '#ffffff')
    ctx.fillText(p.text, x, 0)
    x += ws[i] + sp
  })
  ctx.restore()
}

export function drawNameTags(env) {
  const { ctx, W, H, camera, state } = env
  if (!state.nameTags?.length || !camera) return
  const v = new T.Vector3()
  const camPos = camera.position
  for (const nt of state.nameTags) {
    const c = nt.c; if (!c?.root?.visible) continue
    const s = c.root.scale.x
    const worldHead = new T.Vector3()
    if (c.parts?.head) c.parts.head.getWorldPosition(worldHead)
    else worldHead.set(c.root.position.x, c.root.position.y + 4.45 * s, c.root.position.z)
    const dist = camPos.distanceTo(worldHead)
    if (dist < 2.2) continue // hide if extreme close-up fills the viewport
    const tagWorld = worldHead.clone().add(new T.Vector3(0, (nt.dy ?? 1.22) * s, 0))
    v.copy(tagWorld).project(camera)
    if (v.z > 1 || Math.abs(v.x) > 0.96 || v.y < -0.88 || v.y > 0.96) continue
    const x = (v.x * 0.5 + 0.5) * W
    const y = Math.max(H * 0.045, Math.min(H * 0.80, (-v.y * 0.5 + 0.5) * H))

    if (nt.subtle !== false) {
      const talking = !!c.talking
      const fs = Math.max(11, Math.round(H * 0.021))
      ctx.save()
      ctx.font = `${talking ? 700 : 600} ${fs}px Montserrat, Arial, sans-serif`
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      const padX = Math.round(fs * 0.62), padY = Math.round(fs * 0.28)
      const dotR = Math.round(fs * 0.20), gap = Math.round(fs * 0.34)
      const tw = ctx.measureText(nt.text).width
      const bw = tw + padX * 2 + dotR * 2 + gap, bh = fs + padY * 2
      const rx = Math.max(8, Math.min(W - bw - 8, x - bw / 2)), ry = y - bh / 2
      ctx.globalAlpha = talking ? 0.92 : 0.72
      ctx.fillStyle = 'rgba(12, 16, 24, 0.62)'
      ctx.beginPath(); ctx.roundRect(rx, ry, bw, bh, bh / 2); ctx.fill()
      ctx.lineWidth = Math.max(1, H * 0.0016)
      ctx.strokeStyle = nt.color ?? (talking ? '#7ec8ff' : 'rgba(200, 215, 235, 0.45)')
      ctx.stroke()
      ctx.beginPath(); ctx.arc(rx + padX + dotR, ry + bh / 2, dotR, 0, Math.PI * 2)
      ctx.fillStyle = nt.color ?? '#7ec8ff'; ctx.fill()
      ctx.fillStyle = talking ? '#ffffff' : 'rgba(236, 242, 252, 0.92)'
      ctx.fillText(nt.text, rx + padX + dotR * 2 + gap + tw / 2, ry + bh / 2 + 0.5)
      ctx.restore()
    } else {
      const fs = Math.round(W * 0.058)
      ctx.save(); ctx.font = `900 ${fs}px Montserrat, "Arial Black", sans-serif`
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
      ctx.lineWidth = fs * 0.22; ctx.strokeStyle = '#0a0a0e'; ctx.strokeText(nt.text, x, y)
      ctx.fillStyle = nt.color ?? '#58b8ff'; ctx.fillText(nt.text, x, y)
      ctx.restore()
    }
  }
}

export function drawHudCounters(env) {
  const { ctx, W, H, state } = env
  if (!state.hudCounters?.length) return
  const s = W / 1080
  state.hudCounters.forEach((hc, idx) => {
    const x = W - 44 * s, y = (78 + idx * 116) * s
    ctx.save(); ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
    ctx.font = `900 ${32 * s}px Montserrat, Arial`
    ctx.lineWidth = 8 * s; ctx.strokeStyle = '#08080a'
    ctx.strokeText(hc.label, x, y); ctx.fillStyle = '#ffffff'; ctx.fillText(hc.label, x, y)
    ctx.font = `900 ${46 * s}px Montserrat, Arial`
    const val = `${hc.cur}/${hc.max}`
    ctx.strokeText(val, x, y + 42 * s)
    ctx.fillStyle = hc.cur >= hc.max - 1 ? '#ff4a3d' : '#ffffff'
    ctx.fillText(val, x, y + 42 * s)
    if (hc.dots) {
      for (let i = 0; i < hc.max; i++) {
        const dx = x - (hc.max - 1 - i) * 22 * s - 8 * s, dy = y + 78 * s
        ctx.beginPath(); ctx.arc(dx, dy, 7 * s, 0, Math.PI * 2)
        ctx.fillStyle = i < hc.cur ? (hc.dotColor ?? '#ff5b5b') : 'rgba(255,255,255,0.28)'
        ctx.fill(); ctx.lineWidth = 2.5 * s; ctx.strokeStyle = '#08080a'; ctx.stroke()
      }
    }
    ctx.restore()
  })
}

export function drawComicCallouts(env) {
  const { ctx, W, H, state } = env
  if (!state.comicCallouts?.length) return
  for (const cc of state.comicCallouts) {
    const age = cc.u ?? 0
    if (age < 0 || age > (cc.dur ?? 0.9)) continue
    const k = Math.min(1, age / 0.1), sc = 0.7 + 0.42 * Math.sin(k * Math.PI * 0.75)
    const size = Math.round(W * (cc.size ?? 0.14))
    ctx.save()
    ctx.translate(W * (cc.x ?? 0.5), H * (cc.y ?? 0.18))
    ctx.rotate(((cc.rot ?? -6) * Math.PI) / 180)
    ctx.scale(sc, sc)
    ctx.font = `900 ${size}px "Arial Black", Montserrat, sans-serif`
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
    ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = size * 0.2; ctx.shadowOffsetY = size * 0.08
    ctx.lineWidth = size * 0.2; ctx.strokeStyle = '#0a0a0c'; ctx.strokeText(cc.text, 0, 0)
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0
    ctx.fillStyle = cc.color ?? '#ffd21f'; ctx.fillText(cc.text, 0, 0)
    ctx.restore()
  }
}

export function drawPollCard(env) {
  const { ctx, W, H, state } = env
  const pc = state.pollCard; if (!pc) return
  const s = W / 1080
  ctx.save()
  ctx.fillStyle = 'rgba(8, 10, 16, 0.55)'; ctx.fillRect(0, 0, W, H)
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
  if (pc.subtitle) {
    ctx.font = `700 ${28 * s}px Montserrat, Arial`; ctx.fillStyle = 'rgba(255,255,255,0.85)'
    ctx.fillText(pc.subtitle.toUpperCase(), W / 2, H * 0.22)
  }
  if (pc.part) {
    ctx.beginPath(); ctx.roundRect(W / 2 - 90 * s, H * 0.255, 180 * s, 52 * s, 26 * s)
    ctx.fillStyle = '#e03131'; ctx.fill()
    ctx.font = `800 ${28 * s}px Montserrat, Arial`; ctx.fillStyle = '#fff'
    ctx.fillText(pc.part, W / 2, H * 0.255 + 26 * s)
  }
  ctx.font = `900 ${76 * s}px Montserrat, "Arial Black", sans-serif`
  const qLines = String(pc.question ?? '').split('\n')
  qLines.forEach((ln, i) => {
    const yy = H * 0.36 + i * 86 * s
    ctx.lineWidth = 14 * s; ctx.strokeStyle = '#08080a'; ctx.strokeText(ln, W / 2, yy)
    ctx.fillStyle = i === qLines.length - 1 ? '#ffd21f' : '#ffffff'; ctx.fillText(ln, W / 2, yy)
  })
  ;(pc.options ?? []).forEach((opt, i) => {
    const bw = 540 * s, bh = 96 * s, bx = W / 2 - bw / 2, by = H * 0.54 + i * 124 * s
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 48 * s)
    ctx.fillStyle = i === 0 ? '#e09a1e' : '#c4312b'; ctx.fill()
    ctx.lineWidth = 5 * s; ctx.strokeStyle = '#ffe588'; ctx.stroke()
    ctx.font = `900 ${36 * s}px Montserrat, Arial`; ctx.fillStyle = '#ffffff'
    ctx.fillText(opt, W / 2, by + bh / 2)
  })
  if (pc.cta) {
    ctx.font = `900 ${46 * s}px Montserrat, Arial`
    ctx.lineWidth = 10 * s; ctx.strokeStyle = '#08080a'; ctx.strokeText(pc.cta, W / 2, H * 0.78)
    ctx.fillStyle = '#ffd21f'; ctx.fillText(pc.cta, W / 2, H * 0.78)
  }
  ctx.restore()
}
