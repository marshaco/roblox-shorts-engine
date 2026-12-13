// Sculpted 3D Roblox UGC-style hair builder: solid volumetric curved 4-sided lock prisms (hairClump)
// radiating seamlessly from the crown with layered bangs, side flares, S-curved curtains, and sharp ridge shading.
// Zero exposed cylinder rims; supports: anime_spiky, spiky_up, long_bangs, parted_bangs, pompadour, bob, braid, wavy_long, bun, grandma.
import { T } from './core.js'

function rng(seed) { let s = seed * 9301 + 49297; return () => ((s = (s * 16807) % 2147483647) / 2147483647) }

/**
 * Build a solid 3D curved hair clump/blade with a crisp faceted outer ridge and solid inner volume.
 * pts: [[x,y,z], ...], wMax: half-width peak, thOut: outer ridge height, thIn: inner thickness
 */
function hairClump(pts, wMax, thOut = 0.09, thIn = 0.05, mat, { rootW = 0.45, curl = 0, streakMat = null, isStreak = false } = {}) {
  const curve = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)))
  const N = 12, pos = [], uv = [], idx = []
  const P = new T.Vector3(), tan = new T.Vector3(), side = new T.Vector3(), out = new T.Vector3()
  const center = new T.Vector3(0, 0.08, 0)

  for (let i = 0; i <= N; i++) {
    const u = i / N
    curve.getPoint(u, P)
    curve.getTangent(u, tan)

    out.copy(P).sub(center)
    if (out.lengthSq() < 1e-4) out.set(0, 1, 0.2)
    out.normalize()
    if (Math.abs(out.dot(tan)) > 0.9) out.set(0, 0, 1)
    side.crossVectors(tan, out).normalize()
    out.crossVectors(side, tan).normalize()

    // Full width swell through upper-mid length tapering to a crisp sharp point at u = 1
    const bell = u < 0.35
      ? rootW + (1 - rootW) * Math.sin((u / 0.35) * Math.PI * 0.5)
      : Math.cos(((u - 0.35) / 0.65) * Math.PI * 0.5) ** 0.72
    const w = Math.max(0.002, wMax * bell)
    const to = Math.max(0.002, thOut * (0.55 + 0.45 * bell) + curl * Math.sin(u * Math.PI))
    const ti = Math.max(0.002, thIn * bell)

    // 4 vertices around section: left, outer sharp ridge, right, inner spine
    pos.push(
      P.x - side.x * w, P.y - side.y * w, P.z - side.z * w,
      P.x + out.x * to, P.y + out.y * to, P.z + out.z * to,
      P.x + side.x * w, P.y + side.y * w, P.z + side.z * w,
      P.x - out.x * ti, P.y - out.y * ti, P.z - out.z * ti,
    )
    uv.push(0, u, 0.5, u, 1, u, 0.5, u)
  }

  for (let i = 0; i < N; i++) {
    const a = i * 4, b = a + 4
    // outer left slope, outer right slope, inner right, inner left
    idx.push(
      a + 0, b + 0, a + 1, a + 1, b + 0, b + 1,
      a + 1, b + 1, a + 2, a + 2, b + 1, b + 2,
      a + 2, b + 2, a + 3, a + 3, b + 2, b + 3,
      a + 3, b + 3, a + 0, a + 0, b + 3, b + 0,
    )
  }

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const m = new T.Mesh(geo, isStreak && streakMat ? streakMat : mat)
  m.castShadow = true
  m.receiveShadow = true
  return m
}

function makeHairMaterial(hex) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256
  const g = c.getContext('2d'), base = new T.Color(hex)
  const gr = g.createLinearGradient(0, 0, 0, 256)
  gr.addColorStop(0, '#' + base.clone().multiplyScalar(0.58).getHexString())
  gr.addColorStop(0.45, '#' + base.getHexString())
  gr.addColorStop(0.75, '#' + base.clone().lerp(new T.Color('#ffffff'), 0.14).getHexString())
  gr.addColorStop(1, '#' + base.clone().multiplyScalar(0.72).getHexString())
  g.fillStyle = gr; g.fillRect(0, 0, 128, 256)
  for (let x = 3; x < 128; x += 8) {
    g.fillStyle = x % 16 === 3 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.14)'
    g.fillRect(x, 0, 2, 256)
  }
  const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace
  return new T.MeshPhysicalMaterial({
    map: tex, roughness: 0.44, metalness: 0.02, clearcoat: 0.14, clearcoatRoughness: 0.36, side: T.DoubleSide,
  })
}

/**
 * Build sculpted Roblox UGC hair mounted at head center [0, 0, 0] (+z is front face).
 * Classic head dimensions: radius 0.62, y = -0.60..+0.60.
 */
export function buildUgcHair(hair) {
  const g = new T.Group()
  if (!hair || hair.style === 'none') return g

  const style = {
    swept: 'parted_bangs',
    messy: 'anime_spiky',
    long: 'long_bangs',
  }[hair.style] ?? hair.style

  const r = rng(hair.seed ?? 7)
  const mat = makeHairMaterial(hair.color ?? '#221c1b')
  const streakMat = hair.streakColor ? makeHairMaterial(hair.streakColor) : null
  const add = (m) => { g.add(m); return m }

  // Recessed interior hair dome hidden neatly inside the overlapping sculpted locks (zero ugly cylinder forehead band)
  const core = new T.Mesh(new T.SphereGeometry(0.605, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), mat)
  core.position.set(0, 0.10, -0.02); add(core)

  // Helper: dense overlapping radial helmet shell radiating from crown [0, 0.72, -0.02]
  const radialShell = ({ count = 14, yCrown = 0.70, spreadR = 0.74, tipY = 0.02, tipZBias = -0.04, w = 0.24, th = 0.10, flare = 0.06, frontSkip = 0.65 } = {}) => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (r() - 0.5) * 0.1
      // leave front face open in lower tier so eyes stay clear
      const isFront = Math.cos(a) > frontSkip
      const sy = isFront ? tipY + 0.28 : tipY + (r() - 0.5) * 0.14
      const sx = Math.sin(a), sz = Math.cos(a)
      const radMid = spreadR + flare * 0.5, radTip = spreadR + flare
      add(hairClump([
        [sx * 0.08, yCrown, sz * 0.08 - 0.02],
        [sx * 0.52, yCrown - 0.06, sz * 0.52 - 0.02],
        [sx * radMid, 0.28, sz * radMid + tipZBias * 0.4],
        [sx * radTip, sy, sz * radTip + tipZBias],
      ], w * (isFront ? 0.72 : 1.0), th, th * 0.55, mat))
    }
  }

  // Helper: sculpted overlapping bangs fanning from crown [partX, 0.72, 0.05] cleanly down over forehead (never leaving forehead rim gaps)
  const fullBangs = (count = 8, lenY = 0.16, spread = 0.58, w = 0.16, { partX = 0, sCurve = 0 } = {}) => {
    for (let i = 0; i < count; i++) {
      const u = count === 1 ? 0 : (i / (count - 1)) * 2 - 1
      const xEnd = u * spread
      const xMid = partX + (xEnd - partX) * 0.62 + sCurve * Math.sin(u * Math.PI) * 0.12
      const zFace = 0.69 - Math.abs(u) * 0.12
      const isSt = !!streakMat && ((hair.streakSide ?? 1) > 0 ? (i === count - 2 || i === count - 3) : (i === 1 || i === 2))
      add(hairClump([
        [partX, 0.72, 0.04],
        [xMid * 0.65, 0.66, 0.44 - Math.abs(u) * 0.06],
        [xMid, 0.44, zFace + 0.03],
        [xEnd, lenY + Math.abs(u) * 0.05 + (r() - 0.5) * 0.04, zFace - 0.01],
      ], w, 0.085, 0.045, mat, { rootW: 0.4, streakMat, isStreak: isSt }))
    }
  }

  if (style === 'anime_spiky') {
    // Tier 1: solid lower base locks covering temples, sides & nape down to ear/neck (images (1).jpg)
    radialShell({ count: 14, yCrown: 0.70, spreadR: 0.70, tipY: -0.18, w: 0.25, th: 0.09, flare: 0.14, frontSkip: 0.58 })
    // Overlapping layered front spiky bangs
    fullBangs(9, 0.15, 0.58, 0.155, { partX: 0.04 })
    // Tier 2 & 3: dramatic overlapping 3D spiky blades flaring radially out & back (images (1).jpg)
    for (let ring = 0; ring < 2; ring++) {
      const n = ring === 0 ? 14 : 9
      for (let i = 0; i < n; i++) {
        const a = ((i + ring * 0.45) / n) * Math.PI * 2 + (r() - 0.5) * 0.18
        const sx = Math.sin(a), sz = Math.cos(a)
        const baseR = ring === 0 ? 0.58 : 0.34
        const tipR = (ring === 0 ? 0.94 : 0.86) + r() * 0.16
        const tipH = (ring === 0 ? 0.32 : 0.72) + (sz < 0 ? 0.18 : 0) + r() * 0.14
        add(hairClump([
          [sx * 0.10, 0.70, sz * 0.10 - 0.02],
          [sx * baseR, 0.68 + ring * 0.08, sz * baseR - 0.02],
          [sx * tipR, tipH, sz * tipR - 0.02],
        ], ring === 0 ? 0.20 : 0.18, 0.10, 0.055, mat, { rootW: 0.6 }))
      }
    }
  } else if (style === 'spiky_up') {
    // Super-swept upward spiky anime hair + twin cheek locks framing face (images (2).jpg)
    radialShell({ count: 12, yCrown: 0.72, spreadR: 0.68, tipY: 0.05, w: 0.23, th: 0.09, flare: 0.16, frontSkip: 0.55 })
    for (const sx of [-1, 1]) {
      // Swept forward cheek fangs from images (2).jpg
      add(hairClump([[0, 0.72, 0.12], [sx * 0.38, 0.58, 0.62], [sx * 0.54, 0.22, 0.70], [sx * 0.42, -0.18, 0.62]], 0.16, 0.09, 0.05, mat))
      add(hairClump([[0, 0.74, 0.08], [sx * 0.22, 0.64, 0.66], [sx * 0.28, 0.34, 0.74], [sx * 0.18, 0.16, 0.66]], 0.14, 0.08, 0.045, mat))
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + (r() - 0.5) * 0.15
      const sx = Math.sin(a), sz = Math.cos(a)
      const upTip = 0.92 + (i % 3) * 0.16 + r() * 0.12
      const tipR = 0.55 + (i % 2) * 0.36
      add(hairClump([
        [sx * 0.12, 0.68, sz * 0.12 - 0.04],
        [sx * 0.48, 0.78, sz * 0.48 - 0.04],
        [sx * tipR, upTip, sz * tipR - 0.08],
      ], 0.22, 0.12, 0.06, mat, { rootW: 0.65 }))
    }
  } else if (style === 'long_bangs') {
    // Layered wolf cut + soft S-curtains + jaw flares + optional colored streak + ahoge (images.jpg & images (4).jpg)
    // Crown center-parted soft bangs curving subtly across forehead
    fullBangs(8, 0.18, 0.58, 0.155, { partX: -0.06, sCurve: 1 })
    // Soft feathered cheek/jaw flare layers on both sides (images.jpg signature silhouette)
    for (const sx of [-1, 1]) {
      for (const [k, z0, flareX, tipY] of [[0, 0.42, 0.88, -0.08], [1, 0.18, 0.94, -0.32], [2, -0.08, 0.86, -0.52]]) {
        const isSt = !!streakMat && k === 0 && ((hair.streakSide ?? 1) > 0 ? sx > 0 : sx < 0)
        add(hairClump([
          [sx * 0.08, 0.72, z0 * 0.2],
          [sx * 0.56, 0.54, z0 + 0.12],
          [sx * 0.74, 0.14, z0 + 0.16],
          [sx * flareX, tipY, z0 + 0.04],
        ], 0.19, 0.09, 0.045, mat, { streakMat, isStreak: isSt }))
      }
    }
    // Rich full overlapping S-curved back/shoulder curtains
    for (let i = 0; i < 12; i++) {
      const u = (i / 11) * 2 - 1, ang = u * 1.48
      const sx = Math.sin(ang), sz = -Math.cos(ang)
      const isSt = !!streakMat && ((hair.streakSide ?? 1) > 0 ? i === 9 : i === 2)
      add(hairClump([
        [sx * 0.12, 0.72, sz * 0.12 - 0.02],
        [sx * 0.66, 0.46, sz * 0.66 - 0.02],
        [sx * 0.78, -0.25, sz * 0.76 - 0.06],
        [sx * 0.92, -0.95, sz * 0.82 - 0.14],
        [sx * 0.78, -1.48 - (1 - Math.abs(u)) * 0.16, sz * 0.72 - 0.06],
      ], 0.26, 0.095, 0.05, mat, { streakMat, isStreak: isSt }))
    }
    // Signature wolf-cut crown ahoge curl (images.jpg)
    add(hairClump([[-0.04, 0.72, 0], [0.02, 0.94, 0.04], [0.18, 0.98, 0.10], [0.24, 0.86, 0.12]], 0.06, 0.04, 0.025, mat))
  } else if (style === 'parted_bangs') {
    // Swept overlapping casual boy hair (images (3).jpg & images (6).jpg) — completely shrouds upper head
    radialShell({ count: 14, yCrown: 0.72, spreadR: 0.70, tipY: -0.05, w: 0.25, th: 0.09, flare: 0.08, frontSkip: 0.56 })
    fullBangs(10, 0.13, 0.60, 0.16, { partX: 0.12, sCurve: -0.8 })
  } else if (style === 'pompadour') {
    // Sculpted side & back helmet locks + wide overlapping swept wave crest (zero forehead gaps)
    radialShell({ count: 14, yCrown: 0.70, spreadR: 0.70, tipY: -0.02, w: 0.27, th: 0.10, flare: 0.05, frontSkip: 0.45 })
    fullBangs(6, 0.34, 0.50, 0.16, { partX: -0.10 })
    for (const [ox, w, hPeak] of [[0, 0.36, 0.90], [-0.28, 0.24, 0.78], [0.28, 0.24, 0.78]]) {
      add(hairClump([
        [ox, 0.36, 0.64],
        [ox * 1.05, 0.72, 0.62],
        [ox, hPeak, 0.22],
        [ox * 0.9, 0.74, -0.35],
        [ox * 0.7, 0.42, -0.68],
      ], w, 0.14, 0.08, mat, { rootW: 0.8 }))
    }
  } else if (style === 'bob') {
    radialShell({ count: 12, yCrown: 0.72, spreadR: 0.71, tipY: -0.38, w: 0.26, th: 0.09, flare: 0.08, frontSkip: 0.56 })
    fullBangs(7, 0.19, 0.54, 0.15, { partX: -0.14, sCurve: 0.6 })
  } else if (style === 'braid') {
    radialShell({ count: 10, yCrown: 0.72, spreadR: 0.69, tipY: -0.12, w: 0.25, th: 0.085, flare: 0.04, frontSkip: 0.56 })
    fullBangs(6, 0.18, 0.52, 0.15, { partX: 0, sCurve: 1 })
    const braid = new T.Group()
    for (let i = 0; i < 6; i++) {
      const puff = new T.Mesh(new T.SphereGeometry(0.16 - i * 0.015, 14, 10), mat)
      puff.scale.set(1.1, 0.85, 0.9)
      puff.position.set(0.62 + i * 0.02, -0.05 - i * 0.22, 0.36 + i * 0.05)
      puff.castShadow = true; braid.add(puff)
    }
    add(braid)
  } else if (style === 'wavy_long') {
    fullBangs(7, 0.19, 0.54, 0.15, { partX: 0, sCurve: 1.2 })
    radialShell({ count: 12, yCrown: 0.72, spreadR: 0.74, tipY: -0.95, w: 0.27, th: 0.095, flare: 0.12, frontSkip: 0.56 })
  } else if (style === 'bun') {
    radialShell({ count: 12, yCrown: 0.70, spreadR: 0.68, tipY: 0.08, w: 0.23, th: 0.08, flare: 0.03, frontSkip: 0.56 })
    fullBangs(7, 0.20, 0.50, 0.145)
    const bun = new T.Mesh(new T.SphereGeometry(0.32, 18, 14), mat)
    bun.scale.set(1.05, 0.9, 1.0); bun.position.set(0, 0.78, -0.34); bun.castShadow = true; add(bun)
  } else if (style === 'grandma') {
    for (const [x, y, z, rad] of [[0, 0.64, 0.24, 0.36], [-0.46, 0.42, 0.12, 0.34], [0.46, 0.42, 0.12, 0.34], [0, 0.44, -0.42, 0.39], [-0.4, 0.15, -0.32, 0.32], [0.4, 0.15, -0.32, 0.32]]) {
      const p = new T.Mesh(new T.SphereGeometry(rad, 16, 12), mat); p.position.set(x, y, z); p.castShadow = true; add(p)
    }
  } else {
    radialShell({ count: 12, yCrown: 0.72, spreadR: 0.69, tipY: 0.04, w: 0.24, th: 0.085, flare: 0.05, frontSkip: 0.56 })
    fullBangs(7, 0.16, 0.54, 0.15)
  }

  return g
}
