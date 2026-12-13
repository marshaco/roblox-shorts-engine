// High-resolution layered vector face compositor for Roblox R6/Woman heads.
// 'cartoon' (default): Bold thick-outlined white cartoon eyes with high-contrast black dot pupils,
// close-set panic/shock ovals (00004_N-Z2LO__Gu8 reference), heavy fused brows, and expressive
// tooth-and-tongue mouths.
// 'anime': Winged upper eyelashes, double creases, multi-tone gradient irises, diagonal blush.
// 'comic': Classic solid black pill eyes.
import { T } from './core.js'

export const CLASSIC_FACES = [
  'neutral', 'smile', 'smirk', 'frown', 'sad', 'angry', 'determined', 'oh', 'talk',
  'scream', 'shout', 'scared', 'freezing', 'cry', 'glasses', 'happy', 'sleep', 'grin',
  'cute', 'wink', 'love', 'cool', 'worried', 'teeth', 'dizzy', 'epic', 'laugh', 'squint',
  'bored', 'cat', 'tongue', 'stare', 'star', 'spiral', 'fang', 'lash', 'buck', 'shy',
  'sharp', 'fangs', 'xd', 'shock', 'sweat', 'tear', 'shine', 'mad', 'blank',
]

export const LIPSYNC_FACES = new Set([
  'neutral', 'smile', 'smirk', 'frown', 'sad', 'angry', 'determined', 'stern', 'content',
  'oh', 'talk', 'freezing', 'happy', 'sleep', 'sleepy', 'cute', 'wink', 'love', 'cool',
  'worried', 'nervous', 'squeeze', 'sweat', 'tear', 'cry', 'shock', 'scared', 'shout',
  'scream', 'grin', 'bored', 'cat', 'stare', 'star', 'spiral', 'lash', 'shy', 'squint', 'glare',
])

const INK = '#121016'
const WHITE = '#ffffff'
const CYAN = '#4ecbff'
const TONGUE = '#e86a7f'
const MOUTH_DARK = '#3b0f18'
const MOUTH_ROOF = '#7a1d2d'

function stroke(g, w, col, fn) {
  g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'
  g.beginPath(); fn(); g.stroke()
}
function fillPath(g, col, fn) {
  g.fillStyle = col; g.beginPath(); fn(); g.fill()
}
function disc(g, x, y, r, col) {
  fillPath(g, col, () => g.arc(x, y, r, 0, Math.PI * 2))
}
function shadeHex(hex, k) {
  const c = new T.Color(hex); c.multiplyScalar(k)
  return '#' + c.getHexString()
}

/** Draw one eye (bold thick-outlined cartoon oval with dot pupil OR colored-iris anime eye). */
function drawEye(g, x, y, rx, ry, irisColor, {
  style = 'cartoon', pupil = 0.34, look = [0, 0], lid = 0, lowLid = 0,
  lash = false, side = 1, skin = '#ecc3a6', outline = 6.5, glow = 0, bags = 0,
  wide = false, useIris = false,
} = {}) {
  if (bags > 0) {
    for (let k = 0; k < bags; k++) {
      stroke(g, 2.8, 'rgba(95,62,115,0.6)', () => {
        const yy = y + ry * (1.08 + 0.24 * k)
        g.moveTo(x - rx * 0.85, yy); g.quadraticCurveTo(x, yy + ry * 0.24, x + rx * 0.85, yy)
      })
    }
  }

  const traceEye = () => {
    g.beginPath()
    if (style === 'anime' && !wide) {
      g.moveTo(x - rx * 1.06, y + ry * 0.08)
      g.bezierCurveTo(x - rx * 0.72, y - ry * 1.04, x + rx * 0.72, y - ry * 1.04, x + rx * 1.06, y + ry * 0.08)
      g.bezierCurveTo(x + rx * 0.72, y + ry * 0.96, x - rx * 0.72, y + ry * 0.96, x - rx * 1.06, y + ry * 0.08)
    } else {
      g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    }
  }

  g.save()
  traceEye()
  g.clip()

  // Crisp bright white sclera + subtle top shadow
  g.fillStyle = '#fcfcff'; g.fillRect(x - rx * 1.3, y - ry * 1.3, rx * 2.6, ry * 2.6)
  if (!wide) {
    g.fillStyle = 'rgba(155,168,200,0.28)'; g.fillRect(x - rx * 1.3, y - ry * 1.3, rx * 2.6, ry * 0.42)
  }

  const ix = x + look[0] * rx * 0.32, iy = y + look[1] * ry * 0.32 + (wide ? 0 : ry * 0.03)
  if (style === 'anime' || useIris) {
    const irX = Math.min(rx, ry) * (wide ? 0.50 : 0.68)
    const irY = Math.min(rx, ry) * (wide ? 0.54 : 0.74)
    const gr = g.createLinearGradient(ix, iy - irY, ix, iy + irY)
    gr.addColorStop(0, shadeHex(irisColor, 0.32))
    gr.addColorStop(0.45, irisColor)
    gr.addColorStop(0.85, shadeHex(irisColor, 1.35))
    gr.addColorStop(1, shadeHex(irisColor, 1.55))
    if (glow > 0) {
      g.save(); g.shadowColor = irisColor; g.shadowBlur = irX * 0.9 * glow
      fillPath(g, gr, () => g.ellipse(ix, iy, irX, irY, 0, 0, Math.PI * 2)); g.restore()
    }
    fillPath(g, gr, () => g.ellipse(ix, iy, irX, irY, 0, 0, Math.PI * 2))
    fillPath(g, 'rgba(12,10,20,0.32)', () => g.ellipse(ix, iy - irY * 0.42, irX * 0.88, irY * 0.48, 0, 0, Math.PI * 2))
    stroke(g, Math.max(2, outline * 0.35), shadeHex(irisColor, 0.25), () => g.ellipse(ix, iy, irX, irY, 0, 0, Math.PI * 2))
    fillPath(g, INK, () => g.ellipse(ix, iy + irY * 0.04, irX * pupil, irY * pupil * 1.08, 0, 0, Math.PI * 2))
    fillPath(g, WHITE, () => g.ellipse(ix - irX * 0.34, iy - irY * 0.34, irX * 0.28, irY * 0.22, -0.35, 0, Math.PI * 2))
    disc(g, ix + irX * 0.30, iy + irY * 0.32, irX * 0.12, 'rgba(255,255,255,0.92)')
  } else {
    // Bold classic/reference cartoon pupil: solid crisp black oval/dot + clean glint (frame_130.jpg)
    const pr = Math.min(rx, ry) * pupil
    fillPath(g, INK, () => g.ellipse(ix, iy, pr, pr * (wide ? 1.0 : 1.15), 0, 0, Math.PI * 2))
    if (!wide || pupil > 0.24) {
      disc(g, ix - pr * 0.34, iy - pr * 0.36, Math.max(2.2, pr * 0.28), WHITE)
    }
  }

  // Eyelids
  if (lid > 0) {
    const yl = y - ry + 2 * ry * lid
    g.fillStyle = skin; g.fillRect(x - rx * 1.4, y - ry * 1.4, rx * 2.8, yl - (y - ry * 1.4))
    stroke(g, outline * 1.15, INK, () => { g.moveTo(x - rx * 1.25, yl); g.lineTo(x + rx * 1.25, yl) })
  }
  if (lowLid > 0) {
    const yl = y + ry - 2 * ry * lowLid
    g.fillStyle = skin; g.fillRect(x - rx * 1.4, yl, rx * 2.8, y + ry * 1.4 - yl)
    stroke(g, outline * 0.75, INK, () => { g.moveTo(x - rx * 1.25, yl); g.lineTo(x + rx * 1.25, yl) })
  }
  g.restore()

  // Thick bold outline (frame_130.jpg / images (6).jpg)
  if (style === 'anime' && !wide) {
    stroke(g, outline * 0.58, INK, () => {
      g.moveTo(x - rx * 0.98, y + ry * 0.1)
      g.bezierCurveTo(x - rx * 0.65, y + ry * 0.98, x + rx * 0.65, y + ry * 0.98, x + rx * 0.98, y + ry * 0.1)
    })
    if (lid <= 0.08) {
      fillPath(g, INK, () => {
        g.moveTo(x - rx * 1.06, y + ry * 0.04)
        g.bezierCurveTo(x - rx * 0.68, y - ry * 1.08, x + rx * 0.68, y - ry * 1.08, x + rx * 1.06, y + ry * 0.04)
        g.lineTo(x + side * rx * 1.22, y - ry * 0.24)
        g.bezierCurveTo(x + rx * 0.68, y - ry * 0.80, x - rx * 0.68, y - ry * 0.80, x - rx * 1.06, y + ry * 0.04)
        g.closePath()
      })
      stroke(g, outline * 0.35, 'rgba(30,22,28,0.65)', () => {
        g.moveTo(x - rx * 0.72, y - ry * 1.08); g.quadraticCurveTo(x, y - ry * 1.32, x + rx * 0.72, y - ry * 1.08)
      })
    }
    if (lash) {
      stroke(g, outline * 0.85, INK, () => { g.moveTo(x + side * rx * 0.88, y - ry * 0.22); g.lineTo(x + side * rx * 1.28, y - ry * 0.48) })
    }
  } else {
    stroke(g, outline, INK, () => g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2))
  }
}

function drawTalkMouth(g, cx, cy, S, talk) {
  const k = talk.shape === 'wide' ? 1.28 : talk.shape === 'round' ? 0.72 : 1.05
  const rx = [0, 0.082, 0.104, 0.126][talk.level] * S * k
  const ry = [0, 0.046, 0.076, 0.108][talk.level] * S * (talk.shape === 'round' ? 1.15 : talk.shape === 'wide' ? 0.88 : 1.0)
  g.save()
  g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fillStyle = MOUTH_DARK; g.fill(); g.clip()
  if (talk.level >= 2) disc(g, cx, cy + ry * 0.72, rx * 0.82, TONGUE)
  if (talk.level >= 1 && talk.shape !== 'round') {
    g.fillStyle = WHITE; g.fillRect(cx - rx, cy - ry, rx * 2, ry * (talk.level >= 2 ? 0.40 : 0.32))
  }
  g.restore()
  stroke(g, S * 0.019, INK, () => g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2))
}

function paintFace(g, x0, y0, FS, name, opts = {}) {
  const style = opts.faceStyle ?? 'cartoon'
  const iris = opts.irisColor ?? '#3b82f6'
  const skin = opts.skin ?? '#ecc3a6'
  const glow = opts.eyeGlow ?? 0
  const talk = opts.talk ?? null
  const cx = x0 + FS * 0.5
  const isPanic = ['shock', 'scared', 'scream', 'shout', 'stare'].includes(name)
  const ey = y0 + FS * (isPanic ? 0.46 : 0.48)
  // Close-set touching/near-touching reaction eyes for cartoon panic (frame_130.jpg!)
  const eyeSpread = isPanic && style === 'cartoon' ? 0.132 : 0.195
  const ex = [cx - FS * eyeSpread, cx + FS * eyeSpread]
  const erx = FS * (style === 'anime' ? 0.125 : isPanic ? 0.124 : 0.115)
  const ery = FS * (style === 'anime' ? 0.096 : isPanic ? 0.120 : 0.112)
  const my = y0 + FS * 0.735
  const lw = FS * 0.020
  const outlineW = FS * (style === 'cartoon' ? 0.022 : 0.015)

  const both = (fn) => { fn(ex[0], -1); fn(ex[1], 1) }

  // Bold tapered eyebrows
  const brow = (x, y, tilt, w = FS * 0.105, th = lw * 1.15, s = 1, furrow = false) => {
    fillPath(g, INK, () => {
      g.moveTo(x - w, y + tilt)
      g.quadraticCurveTo(x, y - w * 0.22 - th * 0.4, x + w, y - tilt - th * 0.35)
      g.quadraticCurveTo(x, y - w * 0.10 + th * 0.48, x - w, y + tilt + th * 0.72)
      g.closePath()
    })
    if (furrow) {
      stroke(g, lw * 0.48, INK, () => {
        g.moveTo(x - s * w * 0.90, y + tilt * 0.7 + FS * 0.022)
        g.lineTo(x - s * w * 0.72, y + tilt * 0.7 - FS * 0.015)
      })
    }
  }

  const featheredArcEye = (x, y, s, up = true, r = FS * 0.095) => {
    if (up) {
      fillPath(g, INK, () => {
        g.moveTo(x - r, y + r * 0.16)
        g.quadraticCurveTo(x, y - r * 0.78, x + r, y + r * 0.16)
        g.lineTo(x + s * r * 1.24, y - r * 0.06)
        g.quadraticCurveTo(x, y - r * 0.42, x - r * 0.92, y + r * 0.28)
        g.closePath()
      })
    } else {
      stroke(g, lw * 1.2, INK, () => { g.moveTo(x - r * 0.9, y); g.quadraticCurveTo(x, y + r * 0.65, x + r * 0.9, y) })
    }
  }

  const pillEye = (x, y, rx = FS * 0.048, ry = FS * 0.088) =>
    fillPath(g, INK, () => g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2))

  const drawEyes = (cfg = {}) => {
    if (style === 'comic' && !cfg.forceIris) {
      both((x) => pillEye(x, ey, (cfg.rx ?? 1) * FS * 0.048, (cfg.ry ?? 1) * FS * 0.088))
      return
    }
    both((x, s) => drawEye(g, x, ey, erx * (cfg.scale ?? 1), ery * (cfg.scale ?? 1), cfg.iris ?? iris, {
      style, skin, glow, side: s, lash: opts.lash ?? (style === 'anime'), outline: outlineW,
      look: cfg.look ?? [0, 0], lid: cfg.lid ?? 0, lowLid: cfg.lowLid ?? 0,
      pupil: cfg.pupil ?? (style === 'cartoon' ? 0.34 : 0.42), bags: cfg.bags ?? 0,
      wide: cfg.wide ?? false, useIris: cfg.useIris ?? false,
    }))
  }

  const smile = (w = 0.095, h = 0.048, yy = my, bracket = false) => {
    stroke(g, lw * 0.95, INK, () => { g.moveTo(cx - FS * w, yy); g.quadraticCurveTo(cx, yy + FS * h, cx + FS * w, yy) })
    if (bracket) {
      stroke(g, lw * 0.68, INK, () => {
        g.moveTo(cx + FS * w * 0.98, yy - FS * 0.018); g.quadraticCurveTo(cx + FS * w * 0.86, yy, cx + FS * w * 0.98, yy + FS * 0.02)
      })
    }
  }

  // Open happy mouth with crisp white upper teeth + pink tongue (sheet.jpg row 4 col 5)
  const openD = (w = 0.13, h = 0.13, yy = my - FS * 0.035) => {
    g.save()
    g.beginPath(); g.moveTo(cx - FS * w, yy); g.quadraticCurveTo(cx, yy + FS * h * 1.95, cx + FS * w, yy); g.closePath()
    g.fillStyle = MOUTH_ROOF; g.fill(); g.clip()
    disc(g, cx, yy + FS * h * 1.18, FS * w * 0.92, TONGUE)
    g.fillStyle = WHITE; g.fillRect(cx - FS * w, yy - 2, FS * w * 2, FS * h * 0.36)
    g.restore()
    stroke(g, lw * 0.95, INK, () => { g.moveTo(cx - FS * w, yy); g.quadraticCurveTo(cx, yy + FS * h * 1.95, cx + FS * w, yy); g.closePath() })
  }

  // Inverted panic/shock mouth with upper teeth & tongue (frame_130.jpg!)
  const panicMouth = (w = 0.12, h = 0.095, yy = my + FS * 0.02) => {
    g.save()
    g.beginPath()
    g.moveTo(cx - FS * w, yy + FS * 0.02)
    g.bezierCurveTo(cx - FS * w * 0.75, yy - FS * h * 1.35, cx + FS * w * 0.75, yy - FS * h * 1.35, cx + FS * w, yy + FS * 0.02)
    g.quadraticCurveTo(cx, yy + FS * 0.045, cx - FS * w, yy + FS * 0.02)
    g.closePath()
    g.fillStyle = MOUTH_DARK; g.fill(); g.clip()
    // upper teeth arc & lower pink tongue
    g.fillStyle = WHITE; g.fillRect(cx - FS * w, yy - FS * h * 1.1, FS * w * 2, FS * h * 0.42)
    disc(g, cx, yy + FS * 0.02, FS * w * 0.62, TONGUE)
    g.restore()
    stroke(g, lw * 0.95, INK, () => {
      g.moveTo(cx - FS * w, yy + FS * 0.02)
      g.bezierCurveTo(cx - FS * w * 0.75, yy - FS * h * 1.35, cx + FS * w * 0.75, yy - FS * h * 1.35, cx + FS * w, yy + FS * 0.02)
      g.quadraticCurveTo(cx, yy + FS * 0.045, cx - FS * w, yy + FS * 0.02)
      g.closePath()
    })
  }

  const fangGrin = (w = 0.14, h = 0.12, yy = my - FS * 0.03) => {
    g.save()
    g.beginPath()
    g.moveTo(cx - FS * w, yy); g.quadraticCurveTo(cx, yy + FS * h * 0.45, cx + FS * w, yy)
    g.quadraticCurveTo(cx + FS * w * 0.85, yy + FS * h * 1.35, cx, yy + FS * h * 1.35)
    g.quadraticCurveTo(cx - FS * w * 0.85, yy + FS * h * 1.35, cx - FS * w, yy)
    g.closePath()
    g.fillStyle = WHITE; g.fill(); g.clip()
    stroke(g, lw * 0.55, INK, () => {
      g.moveTo(cx - FS * w, yy + FS * h * 0.58); g.quadraticCurveTo(cx, yy + FS * h * 0.85, cx + FS * w, yy + FS * h * 0.58)
      for (const sx of [-1, 1]) {
        g.moveTo(cx + sx * FS * w * 0.55, yy + FS * h * 0.32)
        g.lineTo(cx + sx * FS * w * 0.45, yy + FS * h * 0.72)
        g.lineTo(cx + sx * FS * w * 0.35, yy + FS * h * 0.36)
      }
    })
    g.restore()
    stroke(g, lw * 0.95, INK, () => {
      g.moveTo(cx - FS * w, yy); g.quadraticCurveTo(cx, yy + FS * h * 0.45, cx + FS * w, yy)
      g.quadraticCurveTo(cx + FS * w * 0.85, yy + FS * h * 1.35, cx, yy + FS * h * 1.35)
      g.quadraticCurveTo(cx - FS * w * 0.85, yy + FS * h * 1.35, cx - FS * w, yy)
      g.closePath()
    })
  }

  const gaspMouth = (rx = 0.08, ry = 0.095, yy = my + FS * 0.005) => {
    g.save()
    g.beginPath(); g.ellipse(cx, yy, FS * rx, FS * ry, 0, 0, Math.PI * 2)
    g.fillStyle = MOUTH_DARK; g.fill(); g.clip()
    disc(g, cx, yy + FS * ry * 0.72, FS * rx * 0.85, TONGUE)
    g.fillStyle = WHITE; g.fillRect(cx - FS * rx, yy - FS * ry, FS * rx * 2, FS * ry * 0.34)
    g.restore()
    stroke(g, lw * 0.95, INK, () => g.ellipse(cx, yy, FS * rx, FS * ry, 0, 0, Math.PI * 2))
  }

  const flatMouth = (w = 0.072, yy = my) => {
    stroke(g, lw * 0.95, INK, () => { g.moveTo(cx - FS * w, yy); g.quadraticCurveTo(cx, yy + FS * 0.006, cx + FS * w, yy) })
  }

  const waveMouth = (w = 0.105, yy = my, n = 4, amp = 0.015) =>
    stroke(g, lw * 0.9, INK, () => {
      g.moveTo(cx - FS * w, yy)
      for (let i = 1; i <= n; i++) g.lineTo(cx - FS * w + (2 * FS * w * i) / n, yy + (i % 2 ? FS * amp : -FS * amp))
    })

  let mouthDrawnByTalk = false
  const mouth = (fn) => {
    if (talk && LIPSYNC_FACES.has(name)) { drawTalkMouth(g, cx, my, FS, talk); mouthDrawnByTalk = true }
    else fn()
  }

  switch (name) {
    case 'neutral':
      drawEyes()
      both((x, s) => brow(x, ey - ery * 1.36, s * FS * 0.006, FS * 0.095, lw * 0.98, s))
      mouth(() => smile(0.078, 0.032, my, true))
      break
    case 'smile':
    case 'cute':
    case 'shine':
      drawEyes({ scale: name === 'shine' || name === 'cute' ? 1.10 : 1 })
      both((x, s) => brow(x, ey - ery * 1.42, -s * FS * 0.008, FS * 0.095, lw * 0.98, s))
      mouth(() => (name === 'smile' && style === 'cartoon' ? openD(0.11, 0.09) : smile(0.088, 0.05, my, true)))
      break
    case 'happy':
    case 'laugh':
      both((x, s) => featheredArcEye(x, ey, s, true))
      both((x, s) => brow(x, ey - ery * 1.40, -s * FS * 0.012, FS * 0.092, lw * 0.95, s))
      mouth(() => openD(0.12, 0.115))
      break
    case 'grin':
    case 'epic':
      drawEyes({ look: name === 'epic' ? [0.1, -0.32] : [0, 0], pupil: 0.30 })
      mouth(() => openD(0.135, 0.13))
      break
    case 'smirk':
      drawEyes({ lid: 0.24, look: [0.28, 0] })
      brow(ex[0], ey - ery * 1.30, FS * 0.014, FS * 0.095, lw, -1)
      brow(ex[1], ey - ery * 1.54, -FS * 0.012, FS * 0.095, lw, 1)
      mouth(() => stroke(g, lw, INK, () => { g.moveTo(cx - FS * 0.075, my + FS * 0.015); g.quadraticCurveTo(cx + FS * 0.02, my + FS * 0.04, cx + FS * 0.095, my - FS * 0.025) }))
      break
    case 'cool':
    case 'bored':
      drawEyes({ lid: 0.36 })
      both((x, s) => brow(x, ey - ery * 1.24, 0, FS * 0.095, lw * 0.98, s))
      mouth(() => (name === 'cool' ? smile(0.085, 0.035, my, true) : flatMouth(0.07)))
      break
    case 'sleep':
    case 'sleepy':
      if (name === 'sleep') both((x, s) => featheredArcEye(x, ey + FS * 0.01, s, false))
      else drawEyes({ lid: 0.50, bags: 1 })
      mouth(() => flatMouth(0.06))
      break
    case 'blink':
      both((x) => stroke(g, lw * 1.1, INK, () => { g.moveTo(x - FS * 0.08, ey); g.lineTo(x + FS * 0.08, ey) }))
      mouth(() => smile(0.075, 0.035))
      break
    case 'squint':
    case 'xd':
      both((x, s) => stroke(g, lw * 1.2, INK, () => {
        g.moveTo(x - s * FS * 0.07, ey - FS * 0.045)
        g.lineTo(x + s * FS * 0.045, ey)
        g.lineTo(x - s * FS * 0.07, ey + FS * 0.045)
      }))
      mouth(() => (name === 'xd' ? openD(0.115, 0.105) : waveMouth(0.08)))
      break
    case 'wink':
      if (style === 'comic') pillEye(ex[0], ey); else drawEye(g, ex[0], ey, erx, ery, iris, { style, skin, glow, side: -1, outline: outlineW })
      featheredArcEye(ex[1], ey, 1, true)
      mouth(() => smile(0.095, 0.055, my, true))
      break
    case 'frown':
    case 'sad':
    case 'worried':
    case 'sweat':
      drawEyes({ look: [0, 0.12], lowLid: name === 'sad' ? 0.16 : 0, pupil: 0.28 })
      both((x, s) => brow(x, ey - ery * 1.38, s * FS * 0.028, FS * 0.098, lw * 1.0, s, true))
      mouth(() => (name === 'worried' || name === 'sweat' ? panicMouth(0.09, 0.06, my + FS * 0.015) : stroke(g, lw, INK, () => { g.moveTo(cx - FS * 0.08, my + FS * 0.025); g.quadraticCurveTo(cx, my - FS * 0.04, cx + FS * 0.08, my + FS * 0.025) })))
      break
    case 'tear':
    case 'cry':
      if (name === 'cry') both((x, s) => featheredArcEye(x, ey, s, false, FS * 0.086))
      else drawEyes({ lowLid: 0.22, look: [0, 0.10], pupil: 0.28 })
      both((x, s) => brow(x, ey - ery * 1.38, s * FS * 0.030, FS * 0.098, lw * 1.0, s, true))
      mouth(() => (name === 'cry' ? panicMouth(0.10, 0.085, my + FS * 0.02) : waveMouth(0.08)))
      break
    case 'angry':
    case 'determined':
    case 'mad':
    case 'sharp':
    case 'teeth':
      drawEyes({ lid: 0.22, pupil: 0.28 })
      both((x, s) => brow(x, ey - ery * 1.05, -s * FS * 0.045, FS * 0.11, lw * 1.35, s, true))
      mouth(() => (['teeth', 'mad', 'sharp'].includes(name) ? fangGrin(0.14, 0.115) : panicMouth(0.10, 0.065, my + FS * 0.02)))
      break
    case 'oh':
    case 'talk':
      drawEyes({ pupil: 0.30 })
      both((x, s) => brow(x, ey - ery * 1.44, -s * FS * 0.014, FS * 0.095, lw * 0.98, s))
      mouth(() => gaspMouth(0.052, 0.062, my + FS * 0.008))
      break
    case 'stern':
      drawEyes({ lid: 0.18, pupil: 0.30 })
      both((x, s) => brow(x, ey - ery * 1.12, -s * FS * 0.034, FS * 0.108, lw * 1.28, s, true))
      mouth(() => stroke(g, lw * 1.05, INK, () => { g.moveTo(cx - FS * 0.082, my + FS * 0.014); g.quadraticCurveTo(cx, my - FS * 0.018, cx + FS * 0.082, my + FS * 0.014) }))
      break
    case 'content':
      drawEyes({ lid: 0.06, pupil: 0.34 })
      both((x, s) => brow(x, ey - ery * 1.38, -s * FS * 0.008, FS * 0.094, lw * 0.94, s))
      mouth(() => smile(0.082, 0.036, my, true))
      break
    case 'nervous':
      drawEyes({ pupil: 0.25, look: [0.12, 0.04] })
      both((x, s) => brow(x, ey - ery * 1.42, s * FS * 0.032, FS * 0.098, lw * 1.02, s, true))
      mouth(() => waveMouth(0.086, my + FS * 0.006, 4, 0.016))
      break
    case 'squeeze':
      both((x, s) => stroke(g, lw * 1.25, INK, () => {
        g.moveTo(x - s * FS * 0.072, ey - FS * 0.048)
        g.lineTo(x + s * FS * 0.045, ey)
        g.lineTo(x - s * FS * 0.072, ey + FS * 0.048)
      }))
      both((x, s) => brow(x, ey - ery * 1.18, -s * FS * 0.038, FS * 0.105, lw * 1.25, s, true))
      mouth(() => fangGrin(0.115, 0.085))
      break
    case 'shock':
    case 'scared':
    case 'stare':
      // Bold close-set wide white eyes + tiny shrunk dot pupils + heavy brows right on upper eye rim (frame_130.jpg)
      drawEyes({ scale: 1.06, pupil: 0.20, forceIris: false, wide: true })
      both((x, s) => brow(x, ey - ery * 1.18, s * (name === 'scared' ? 0.026 : -0.015) * FS, FS * 0.105, lw * 1.25, s, true))
      mouth(() => (name === 'stare' ? flatMouth(0.062) : panicMouth(0.125, 0.095, my + FS * 0.025)))
      break
    case 'shout':
    case 'scream':
      drawEyes({ scale: 1.08, pupil: 0.19, forceIris: false, wide: true })
      both((x, s) => brow(x, ey - ery * 1.12, -s * FS * 0.036, FS * 0.11, lw * 1.35, s, true))
      mouth(() => panicMouth(0.14, 0.115, my + FS * 0.025))
      break
    case 'love':
    case 'star':
      both((x) => {
        fillPath(g, name === 'love' ? '#e83858' : '#ffd21f', () => {
          const r = FS * 0.088
          if (name === 'love') {
            g.arc(x - r * 0.45, ey - r * 0.15, r * 0.5, Math.PI, 0)
            g.arc(x + r * 0.45, ey - r * 0.15, r * 0.5, Math.PI, 0)
            g.lineTo(x, ey + r * 0.95); g.closePath()
          } else {
            for (let i = 0; i < 10; i++) {
              const a = (i * Math.PI) / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r
              g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, ey + Math.sin(a) * rr)
            }
            g.closePath()
          }
        })
      })
      mouth(() => smile(0.095, 0.06, my, true))
      break
    case 'dizzy':
    case 'spiral':
      both((x) => {
        stroke(g, lw * 0.9, INK, () => {
          for (let i = 0; i <= 45; i++) {
            const a = (i / 45) * Math.PI * 5, rr = (i / 45) * FS * 0.088
            g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, ey + Math.sin(a) * rr)
          }
        })
      })
      mouth(() => waveMouth(0.09))
      break
    case 'glasses': {
      if (opts.slot) {
        for (const [idx, ch] of ['!', '$'].entries()) {
          const x = ex[idx], rw = FS * 0.145, rh = FS * 0.155
          g.fillStyle = WHITE; g.fillRect(x - rw / 2, ey - rh / 2, rw, rh)
          g.strokeStyle = INK; g.lineWidth = lw; g.strokeRect(x - rw / 2, ey - rh / 2, rw, rh)
          g.fillStyle = INK; g.font = `900 ${Math.round(FS * 0.12)}px Montserrat, Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'
          g.fillText(ch, x, ey + 2)
        }
      } else {
        drawEyes({ forceIris: true })
        both((x) => stroke(g, lw * 0.85, INK, () => g.arc(x, ey, FS * 0.12, 0, Math.PI * 2)))
        stroke(g, lw * 0.75, INK, () => { g.moveTo(ex[0] + FS * 0.12, ey); g.lineTo(ex[1] - FS * 0.12, ey) })
      }
      mouth(() => smile(0.09, 0.05))
      break
    }
    case 'cat':
      drawEyes()
      stroke(g, lw * 0.9, INK, () => {
        g.moveTo(cx - FS * 0.08, my); g.quadraticCurveTo(cx - FS * 0.04, my + FS * 0.05, cx, my)
        g.quadraticCurveTo(cx + FS * 0.04, my + FS * 0.05, cx + FS * 0.08, my)
      })
      break
    case 'tongue':
      both((x, s) => featheredArcEye(x, ey, s, true))
      openD(0.115, 0.10)
      fillPath(g, TONGUE, () => g.ellipse(cx, my + FS * 0.068, FS * 0.048, FS * 0.055, 0, 0, Math.PI * 2))
      break
    case 'blank':
      break
    default:
      drawEyes()
      mouth(() => smile(0.085, 0.045, my, true))
  }

  if (!mouthDrawnByTalk && talk && LIPSYNC_FACES.has(name)) {
    drawTalkMouth(g, cx, my, FS, talk)
  }

  if (opts.blush || ['happy', 'cute', 'shine', 'shy', 'wink', 'laugh'].includes(name)) {
    both((x, s) => {
      const bx = x + s * FS * 0.045, by = ey + ery * 1.38
      fillPath(g, 'rgba(255, 118, 134, 0.35)', () => g.ellipse(bx, by, FS * 0.065, FS * 0.032, 0, 0, Math.PI * 2))
      for (let i = -1; i <= 1; i++) {
        stroke(g, lw * 0.5, 'rgba(240, 96, 128, 0.78)', () => {
          const ox = bx + i * FS * 0.025
          g.moveTo(ox - FS * 0.012, by + FS * 0.022)
          g.lineTo(ox + FS * 0.012, by - FS * 0.022)
        })
      }
    })
  }

  if (opts.sweat || ['sweat', 'scared', 'worried', 'shock', 'nervous'].includes(name)) {
    const sx = x0 + FS * 0.87, sy = y0 + FS * 0.25, sr = FS * 0.028
    fillPath(g, CYAN, () => {
      g.moveTo(sx, sy - sr * 2.1); g.quadraticCurveTo(sx + sr * 1.2, sy + sr * 0.4, sx, sy + sr * 1.1)
      g.quadraticCurveTo(sx - sr * 1.2, sy + sr * 0.4, sx, sy - sr * 2.1)
    })
    stroke(g, lw * 0.45, INK, () => {
      g.moveTo(sx, sy - sr * 2.1); g.quadraticCurveTo(sx + sr * 1.2, sy + sr * 0.4, sx, sy + sr * 1.1)
      g.quadraticCurveTo(sx - sr * 1.2, sy + sr * 0.4, sx, sy - sr * 2.1)
    })
  }

  if (opts.tear || name === 'tear' || name === 'cry') {
    const sides = opts.tear === 'left' ? [0] : opts.tear === 'right' ? [1] : name === 'cry' ? [0, 1] : [1]
    for (const idx of sides) {
      const tx = ex[idx] + (idx === 0 ? -FS * 0.01 : FS * 0.01)
      const ty = ey + ery * 0.72
      const gr = g.createLinearGradient(tx, ty, tx, ty + FS * 0.32)
      gr.addColorStop(0, 'rgba(120, 215, 255, 0.92)')
      gr.addColorStop(1, 'rgba(120, 215, 255, 0.35)')
      fillPath(g, gr, () => {
        g.moveTo(tx - FS * 0.022, ty); g.lineTo(tx + FS * 0.022, ty)
        g.lineTo(tx + FS * 0.026, ty + FS * 0.30)
        g.arc(tx, ty + FS * 0.30, FS * 0.026, 0, Math.PI)
        g.closePath()
      })
    }
  }

  if (opts.soot) {
    g.fillStyle = 'rgba(26, 24, 28, 0.88)'
    g.fillRect(x0 - FS * 0.5, y0 - FS * 0.2, FS * 2, FS * 1.4)
    both((x) => pillEye(x, ey, FS * 0.042, FS * 0.078))
    flatMouth(0.08)
  }
}

/** Build a crisp 1024x512 CanvasTexture for the cylindrical LatheGeometry Roblox head. */
export function buildFaceTexture(skin, name, opts = {}) {
  const W = 1024, H = 512
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H
  const g = cv.getContext('2d')
  g.fillStyle = skin; g.fillRect(0, 0, W, H)
  const FS = 340
  paintFace(g, (W - FS) / 2, (H - FS) / 2 + 10, FS, name, { ...opts, skin })
  const tex = new T.CanvasTexture(cv)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}
