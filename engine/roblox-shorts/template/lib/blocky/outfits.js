// Clean Roblox-style UV clothing textures and wrist text decal compositor.
// Eliminates muddy black edge vignettes so outfits stay vibrant like native Roblox Studio Shirt/Pants templates,
// while supporting custom graphic prints (band logo, varsity emblem, dino pajamas, apron, labcoat, armor, wrist names).
import { T } from './core.js'

function rng(seed) { let s = seed * 9301 + 49297; return () => ((s = (s * 16807) % 2147483647) / 2147483647) }
function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8
  return t
}
const shade = (hex, k) => { const c = new T.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString() }

function subtleCloth(g, w, h, color, r, amt = 0.025) {
  g.fillStyle = color; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 24; i++) {
    const x = r() * w, y = r() * h, rad = (0.04 + r() * 0.09) * Math.max(w, h), light = r() < 0.55
    const gr = g.createRadialGradient(x, y, 0, x, y, rad)
    gr.addColorStop(0, light ? `rgba(255,255,255,${amt})` : `rgba(0,0,0,${amt * 1.4})`)
    gr.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = gr; g.fillRect(0, 0, w, h)
  }
}

function ribs(g, x, y, w, h, color) {
  g.fillStyle = shade(color, 0.88); g.fillRect(x, y, w, h)
  g.strokeStyle = shade(color, 0.65); g.lineWidth = 2
  for (let i = x + 4; i < x + w; i += 8) { g.beginPath(); g.moveTo(i, y); g.lineTo(i, y + h); g.stroke() }
  g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x, y, w, 3)
}

function starPath(g, x, y, r, rot = 0) {
  g.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = rot + (i * Math.PI) / 5 - Math.PI / 2, rr = i % 2 ? r * 0.44 : r
    g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
  g.closePath()
}

function drawGraphicEmblem(g, w, h, kind, top) {
  const ink = top.ink ?? '#f4f4f6'
  if (kind === 'band') {
    // Gothic band graphic tee (Ref 1 Grim)
    g.save(); g.strokeStyle = ink; g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'
    g.lineWidth = 6
    for (let i = -2; i <= 2; i++) {
      g.beginPath(); g.moveTo(w * 0.5 + i * 32, h * 0.24); g.quadraticCurveTo(w * 0.5 + i * 52, h * 0.42, w * 0.5 + i * 36, h * 0.64); g.stroke()
    }
    g.font = '900 54px Georgia, serif'; g.fillText(top.text ?? 'SHADOW', w * 0.5, h * 0.37)
    g.font = '900 42px Georgia, serif'; g.fillText(top.subtext ?? 'HORIZON', w * 0.5, h * 0.49)
    g.restore()
  } else if (kind === 'varsity') {
    // Varsity chest emblem positioned cleanly on chest pocket beside center placket
    g.save(); g.fillStyle = ink; g.font = '900 78px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
    g.fillText(top.text ?? 'NY', w * 0.82, h * 0.34)
    g.restore()
  } else if (kind === 'dino') {
    // Cute cartoon dinosaurs pattern (Ref 1 pajama top)
    const cols = ['#409858', '#d97a38', '#4888c8']
    for (const [idx, [px, py, sc]] of [[0.24, 0.28, 0.85], [0.66, 0.46, 1.05], [0.34, 0.72, 0.9]].entries()) {
      g.save(); g.translate(w * px, h * py); g.scale(sc, sc); g.fillStyle = cols[idx % cols.length]
      g.beginPath(); g.ellipse(0, 0, 44, 28, 0, 0, Math.PI * 2); g.fill()
      g.beginPath(); g.ellipse(38, -24, 22, 18, 0, 0, Math.PI * 2); g.fill()
      g.beginPath(); g.moveTo(-36, 4); g.lineTo(-76, 18); g.lineTo(-32, 20); g.closePath(); g.fill()
      g.fillRect(-24, 18, 14, 24); g.fillRect(10, 18, 14, 24)
      g.fillStyle = '#fff'; g.beginPath(); g.arc(44, -28, 4.5, 0, Math.PI * 2); g.fill()
      g.restore()
    }
  } else if (kind === 'heart') {
    g.fillStyle = ink; g.beginPath(); g.arc(224, 220, 38, Math.PI, 0); g.arc(288, 220, 38, Math.PI, 0); g.lineTo(256, 310); g.closePath(); g.fill()
  } else if (kind === 'bolt') {
    g.fillStyle = ink; g.beginPath(); g.moveTo(276, 140); g.lineTo(206, 260); g.lineTo(256, 260); g.lineTo(234, 370); g.lineTo(314, 240); g.lineTo(262, 240); g.closePath(); g.fill()
  } else if (kind === 'star') {
    g.fillStyle = ink; starPath(g, 256, 256, 74, 0); g.fill()
  }
}

/** Generate front, back, side, arm, and cap CanvasTextures for any Classic/Woman top. */
export function buildTopTextures(top = { kind: 'tee', color: '#c41e2c' }, skin = '#ecc3a6') {
  const c = top.color ?? '#2b4c9a', inner = top.inner ?? '#f4f4f6', r = rng(top.seed ?? 3)
  const base = (g, w, h) => {
    if (top.kind === 'plaid') {
      g.fillStyle = c; g.fillRect(0, 0, w, h)
      for (let i = 0; i < w; i += 64) {
        g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(i, 0, 24, h); g.fillRect(0, i, w, 24)
        g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(i + 38, 0, 6, h); g.fillRect(0, i + 38, w, 6)
      }
    } else if (top.kind === 'armor') {
      g.fillStyle = c; g.fillRect(0, 0, w, h)
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(36, 36, w - 72, h * 0.42)
      g.strokeStyle = shade(c, 0.45); g.lineWidth = 10; g.strokeRect(36, 36, w - 72, h * 0.42)
      g.fillStyle = shade(c, 0.55); g.fillRect(0, h * 0.72, w, 46)
    } else {
      subtleCloth(g, w, h, c, r, top.kind === 'jacket' ? 0.04 : 0.02)
    }
  }
  const crop = (g, w, h) => {
    if (top.crop) { g.fillStyle = skin; g.fillRect(0, h * 0.62, w, h); g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, h * 0.62 - 5, w, 5) }
  }
  const hem = (g, w, h) => { if (['jacket', 'hoodie', 'zip', 'varsity'].includes(top.kind)) ribs(g, 0, h - 50, w, 50, c) }

  const front = makeCanvas(512, 512, (g, w, h) => {
    base(g, w, h)
    if (top.kind === 'jacket' || top.kind === 'varsity') {
      if (top.kind === 'varsity') {
        g.fillStyle = inner; g.fillRect(160, 0, 192, h)
        g.fillStyle = shade(c, 0.85); g.fillRect(160, 0, 14, h); g.fillRect(338, 0, 14, h)
        g.fillStyle = '#f4f4f6'; for (let y = 70; y < h - 70; y += 84) { g.beginPath(); g.arc(178, y, 7, 0, 7); g.arc(334, y, 7, 0, 7); g.fill() }
        drawGraphicEmblem(g, w, h, 'varsity', top)
      } else {
        g.fillStyle = inner; g.beginPath(); g.moveTo(206, 0); g.lineTo(306, 0); g.lineTo(256, 96); g.closePath(); g.fill()
        g.strokeStyle = shade(c, 0.55); g.lineWidth = 9; g.beginPath(); g.moveTo(202, 0); g.lineTo(256, 100); g.lineTo(310, 0); g.stroke()
        g.strokeStyle = '#d4d8e2'; g.lineWidth = 6; g.beginPath(); g.moveTo(256, 98); g.lineTo(256, h); g.stroke()
      }
    } else if (top.kind === 'suit' || top.kind === 'labcoat') {
      const coat = top.kind === 'labcoat'
      g.fillStyle = inner; g.beginPath(); g.moveTo(176, 0); g.lineTo(336, 0); g.lineTo(256, coat ? 230 : 190); g.closePath(); g.fill()
      g.fillStyle = top.tie ?? (coat ? '#22242c' : shade(c, 0.6)); g.beginPath(); g.moveTo(242, 20); g.lineTo(270, 20); g.lineTo(265, 62); g.lineTo(278, 165); g.lineTo(256, 204); g.lineTo(234, 165); g.lineTo(247, 62); g.closePath(); g.fill()
      for (const sx of [-1, 1]) {
        g.fillStyle = shade(c, coat ? 0.92 : 0.76); g.beginPath(); g.moveTo(256 + sx * 84, 0); g.lineTo(256 + sx * 148, 0); g.lineTo(256 + sx * 116, 150); g.lineTo(256 + sx * 8, 250); g.lineTo(256 + sx * 4, 190); g.closePath(); g.fill()
        g.strokeStyle = shade(c, 0.45); g.lineWidth = 7; g.stroke()
      }
      g.strokeStyle = shade(c, 0.45); g.lineWidth = 6; g.beginPath(); g.moveTo(256, 250); g.lineTo(256, h); g.stroke()
      if (coat) {
        // chest badge & pockets (Ref 2 Vantor / Ref 3 Newt)
        g.fillStyle = top.badge ?? '#2e6fe8'; g.fillRect(318, 175, 58, 42)
        g.strokeStyle = '#3a3d46'; g.lineWidth = 5; g.strokeRect(56, 300, 120, 110); g.strokeRect(336, 300, 120, 110)
      }
    } else if (top.kind === 'apron') {
      g.fillStyle = top.apron ?? '#5ea6c8'; g.fillRect(92, 128, 328, h - 128)
      g.fillRect(118, 0, 34, 134); g.fillRect(360, 0, 34, 134)
      g.fillStyle = '#d83838'; g.fillRect(344, 210, 42, 22)
    } else if (top.kind === 'hoodie') {
      g.strokeStyle = shade(c, 0.62); g.lineWidth = 7; g.beginPath(); g.moveTo(150, 0); g.quadraticCurveTo(256, 116, 362, 0); g.stroke()
      g.strokeStyle = '#f2f2f4'; g.lineWidth = 7; for (const x of [224, 288]) { g.beginPath(); g.moveTo(x, 56); g.lineTo(x, 198); g.stroke() }
      g.strokeStyle = shade(c, 0.62); g.lineWidth = 5; g.strokeRect(148, 304, 216, 128)
    } else if (top.kind === 'zip') {
      g.fillStyle = inner; g.beginPath(); g.moveTo(190, 0); g.lineTo(322, 0); g.lineTo(256, 120); g.closePath(); g.fill()
      g.strokeStyle = shade(c, 0.42); g.lineWidth = 9; g.beginPath(); g.moveTo(186, 0); g.lineTo(256, 124); g.lineTo(326, 0); g.stroke()
      g.strokeStyle = '#d8dbe2'; g.lineWidth = 8; g.beginPath(); g.moveTo(256, 122); g.lineTo(256, h); g.stroke()
      g.strokeStyle = '#e9e9ec'; g.lineWidth = 6; for (const x of [214, 298]) { g.beginPath(); g.moveTo(x, 60); g.lineTo(x + (x < 256 ? -6 : 6), 210); g.stroke() }
    } else if (top.kind === 'tee') {
      g.strokeStyle = shade(c, 0.68); g.lineWidth = 12; g.beginPath(); g.arc(256, -20, 86, 0.25, Math.PI - 0.25); g.stroke()
    } else if (top.kind === 'plaid') {
      g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 5; g.beginPath(); g.moveTo(256, 0); g.lineTo(256, h); g.stroke()
      g.fillStyle = '#efefef'; for (let y = 70; y < h; y += 90) { g.beginPath(); g.arc(256, y, 8, 0, 7); g.fill() }
    } else if (top.kind === 'denim') {
      g.fillStyle = inner; g.fillRect(170, 0, 172, h)
      if (top.stripes) { g.fillStyle = shade(inner, 0.72); for (let y = 30; y < h; y += 46) g.fillRect(170, y, 172, 16) }
      for (const sx of [-1, 1]) {
        const x0 = sx < 0 ? 0 : 342
        g.fillStyle = c; g.fillRect(x0, 0, 170, h)
        g.strokeStyle = '#d9b46a'; g.lineWidth = 4; g.setLineDash([10, 7])
        g.strokeRect(256 + sx * 110, 210, sx * 120, 80); g.setLineDash([])
      }
    } else if (top.kind === 'vest') {
      g.fillStyle = inner; g.beginPath(); g.moveTo(180, 0); g.lineTo(332, 0); g.lineTo(256, 170); g.closePath(); g.fill()
      for (const y of [250, 380]) { g.fillStyle = '#e9edf0'; g.fillRect(0, y, w, 50); g.fillStyle = '#f7e24a'; g.fillRect(0, y + 14, w, 22) }
    } else if (top.kind === 'uniform') {
      g.fillStyle = shade(c, 0.8); for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(256, 60); g.lineTo(256 + sx * 96, 0); g.lineTo(256 + sx * 60, 110); g.closePath(); g.fill() }
      g.fillStyle = top.tie ?? '#1c2233'; g.beginPath(); g.moveTo(240, 50); g.lineTo(272, 50); g.lineTo(284, 300); g.lineTo(256, 340); g.lineTo(228, 300); g.closePath(); g.fill()
    } else if (top.kind === 'letter') {
      g.fillStyle = top.box ?? '#ffffff'; g.fillRect(126, 130, 260, 260); g.strokeStyle = top.ink ?? '#d8322c'; g.lineWidth = 14; g.strokeRect(126, 130, 260, 260)
      g.fillStyle = top.ink ?? '#d8322c'; g.font = '700 220px Montserrat, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(top.text ?? 'A').slice(0, 2), 256, 268)
    } else if (top.kind === 'stripes') {
      g.fillStyle = inner; for (let y = 50; y < h; y += 100) g.fillRect(0, y, w, 46)
    } else if (top.kind === 'graphic') {
      g.strokeStyle = shade(c, 0.68); g.lineWidth = 10; g.beginPath(); g.arc(256, -20, 82, 0.25, Math.PI - 0.25); g.stroke()
    }
    if (top.graphic) drawGraphicEmblem(g, w, h, top.graphic, top)
    if (top.print === 'stars') {
      g.strokeStyle = '#ffffff'; g.lineWidth = 8
      for (const [x, y, s] of [[120, 372, 42], [410, 260, 26]]) { starPath(g, x, y, s, 0.2); g.stroke() }
    }
    if (top.customDraw) top.customDraw(g, w, h, 'front')
    hem(g, w, h); crop(g, w, h)
  })

  const plain = makeCanvas(256, 512, (g, w, h) => { base(g, w, h); hem(g, w, h); crop(g, w, h) })
  const back = makeCanvas(512, 512, (g, w, h) => {
    base(g, w, h)
    if (top.kind === 'varsity' && top.graphic === 'varsity') drawGraphicEmblem(g, w, h, 'varsity', { ...top, text: top.text ?? 'NY' })
    if (top.kind === 'apron') { g.fillStyle = top.apron ?? '#5ea6c8'; g.fillRect(0, 320, w, 32) }
    if (top.customDraw) top.customDraw(g, w, h, 'back')
    hem(g, w, h); crop(g, w, h)
  })

  const short = ['tee', 'letter', 'stripes', 'graphic'].includes(top.kind)
  const sleeve = top.sleeve ?? (top.kind === 'vest' ? 0 : short ? 0.36 : 0.78)
  const makeArmTex = (wristText, wristGlow) => makeCanvas(256, 512, (g, w, h) => {
    g.fillStyle = skin; g.fillRect(0, 0, w, h)
    g.save(); g.beginPath(); g.rect(0, 0, w, h * sleeve); g.clip(); base(g, w, h)
    if (top.kind === 'stripes') { g.fillStyle = inner; for (let y = 50; y < h; y += 100) g.fillRect(0, y, w, 46) }
    g.restore()
    if (['jacket', 'hoodie', 'zip', 'varsity'].includes(top.kind)) ribs(g, 0, h * sleeve - 40, w, 40, c)
    else if (sleeve > 0.05 && sleeve < 0.98) {
      g.fillStyle = shade(c, 0.65); g.fillRect(0, h * sleeve - 8, w, 8)
    }
    if (top.gloves) {
      g.fillStyle = top.gloves; g.fillRect(0, h * 0.80, w, h * 0.20)
    }
    if (wristText) {
      g.save()
      g.fillStyle = wristGlow ? '#fff4b8' : '#1b1822'
      if (wristGlow) { g.shadowColor = wristGlow; g.shadowBlur = 18 }
      g.font = '700 42px "Comic Sans MS", "Bradley Hand", Montserrat, sans-serif'
      g.textAlign = 'center'; g.textBaseline = 'middle'
      g.fillText(wristText, w / 2, h * 0.87)
      g.restore()
    }
  })

  const arm = makeArmTex(null, null)
  const armL = top.customArmL ? makeCanvas(256, 512, (g, w, h) => top.customArmL(g, w, h, top, skin)) : arm
  const armR = top.customArmR ? makeCanvas(256, 512, (g, w, h) => top.customArmR(g, w, h, top, skin)) : arm
  const cap = makeCanvas(64, 64, (g, w, h) => base(g, w, h))
  return { front, back, plain, arm, armL, armR, cap, makeArmTex }
}

/** Generate front, side, and cap CanvasTextures for pants/skirts/shorts. */
export function buildPantsTextures(pants = { kind: 'jeans', color: '#213358' }, skin = '#ecc3a6') {
  const c = pants.color ?? '#213358', r = rng(pants.seed ?? 5)
  const leg = (side) => makeCanvas(256, 512, (g, w, h) => {
    subtleCloth(g, w, h, c, r, pants.kind === 'jeans' ? 0.06 : 0.025)
    if (pants.kind === 'jeans') {
      const wash = g.createLinearGradient(0, 0, w, 0)
      wash.addColorStop(0, 'rgba(0,0,0,0)'); wash.addColorStop(0.5, 'rgba(155,180,230,0.22)'); wash.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = wash; g.fillRect(0, 30, w, h - 100)
      g.strokeStyle = '#c8b28a'; g.lineWidth = 3; g.setLineDash([9, 6])
      if (side === 'front') { g.beginPath(); g.moveTo(18, 0); g.quadraticCurveTo(38, 100, 190, 110); g.stroke() }
      g.beginPath(); g.moveTo(0, h - 42); g.lineTo(w, h - 42); g.stroke(); g.setLineDash([])
    } else if (pants.kind === 'stripe') {
      g.fillStyle = '#f4f4f6'; for (const y of [h - 140, h - 102, h - 64]) g.fillRect(0, y, w, 18)
    } else if (pants.kind === 'armor') {
      g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(24, 30, w - 48, 160)
      g.strokeStyle = shade(c, 0.4); g.lineWidth = 6; g.strokeRect(24, 30, w - 48, 160)
    }
    if (pants.chain && side === 'front') {
      g.strokeStyle = '#d4dae2'; g.lineWidth = 6; g.setLineDash([10, 5])
      g.beginPath(); g.moveTo(18, 22); g.quadraticCurveTo(w * 0.45, 160, w - 18, 86); g.stroke()
      g.setLineDash([])
    }
    if (pants.kind === 'shorts' || pants.kind === 'skirt') {
      const cut = pants.kind === 'skirt' ? 0.48 : 0.40
      g.fillStyle = skin; g.fillRect(0, h * cut, w, h)
      g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0, h * cut - 5, w, 5)
    }
    const sh = pants.shoes ?? shade(c, 0.46)
    g.fillStyle = sh; g.fillRect(0, h - 56, w, 56)
    g.fillStyle = pants.sole ?? shade(sh, 0.45); g.fillRect(0, h - 14, w, 14)
    if (side === 'front') { g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(w * 0.25, h - 48, w * 0.5, 8) }
  })
  return {
    front: leg('front'), side: leg('side'),
    cap: makeCanvas(64, 64, (g, w, h) => { g.fillStyle = pants.sole ?? shade(pants.shoes ?? c, 0.5); g.fillRect(0, 0, w, h) }),
  }
}
