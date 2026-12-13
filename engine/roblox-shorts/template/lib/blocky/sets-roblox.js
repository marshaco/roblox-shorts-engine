// Cohesive modular Roblox-style set templates and diegetic 3D story props (Phase C).
// Provides densely dressed, shadow-lit sets matching the reference videos' architecture & storytelling detail:
//   classroom, cafeteria, bedroom, kitchen, station, cemetery, arena, hospital
// Plus diegetic props: digitalClock, wallCalendar, notebookProp, tombstone.
import { T } from './core.js'
import { texturize } from './places.js'

const mat = (color, rough = 0.72) => new T.MeshStandardMaterial({ color, roughness: rough })
function box(parent, w, h, d, color, x, y, z, kind) {
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), typeof color === 'string' ? mat(color) : color)
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true
  if (kind) m.userData.tex = kind
  parent.add(m); return m
}
function signTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8
  return t
}
function board(w, h, draw, bg = '#fff') {
  const t = signTex(1024, Math.max(128, Math.round((1024 * h) / w)), draw)
  const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: t, roughness: 0.75, color: '#ffffff' }))
  m.userData.tex = 'none'; return m
}

/** 3D glowing digital clock prop (Ref 1 "11:58" -> "11:59"). */
export function digitalClock(timeStr = '11:58', color = '#4dff9a') {
  const g = new T.Group()
  box(g, 2.2, 1.05, 0.9, '#1b1d24', 0, 0.525, 0)
  const t = signTex(512, 256, (c, W, H) => {
    c.fillStyle = '#090c10'; c.fillRect(0, 0, W, H)
    c.fillStyle = color; c.shadowColor = color; c.shadowBlur = 22
    c.font = '700 148px "Courier New", monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'
    c.fillText(timeStr, W / 2, H / 2 + 6)
  })
  const face = new T.Mesh(new T.PlaneGeometry(1.9, 0.8), new T.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: color, emissiveIntensity: 1.5, roughness: 0.3 }))
  face.position.set(0, 0.525, 0.46); face.userData.tex = 'none'; g.add(face)
  g.userData.carried = true
  return g
}

/** Readable fridge/wall calendar prop (Ref 1 "NOVEMBER" with marked day). */
export function wallCalendar(month = 'NOVEMBER', markDay = 13, note = 'MY 16TH!') {
  const t = signTex(512, 640, (c, W, H) => {
    c.fillStyle = '#f8f6f0'; c.fillRect(0, 0, W, H)
    c.fillStyle = '#d4362e'; c.fillRect(0, 0, W, 110)
    c.fillStyle = '#fff'; c.font = '800 54px Montserrat, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'
    c.fillText(month, W / 2, 56)
    c.fillStyle = '#22242c'; c.font = '700 32px Montserrat, Arial'
    const cw = (W - 48) / 7, ch = 68
    for (let d = 1; d <= 30; d++) {
      const col = (d - 1) % 7, row = Math.floor((d - 1) / 7), x = 24 + col * cw + cw / 2, y = 160 + row * ch
      if (d === markDay) {
        c.fillStyle = '#e02a2a'; c.fillRect(x - cw * 0.42, y - 24, cw * 0.84, 48)
        c.fillStyle = '#fff'; c.fillText(String(d), x, y)
        c.fillStyle = '#e02a2a'; c.font = '700 22px Montserrat, Arial'; c.fillText(note, x, y + 36)
        c.fillStyle = '#22242c'; c.font = '700 32px Montserrat, Arial'
      } else c.fillText(String(d), x, y)
    }
  })
  const m = new T.Mesh(new T.PlaneGeometry(2.2, 2.75), new T.MeshStandardMaterial({ map: t, roughness: 0.8 }))
  m.userData.tex = 'none'; return m
}

/** Open notebook with crossed-out red ink lines (Ref 1 Death's ledger). */
export function notebookProp(entries = ['Silas Penn\n9 Jul 1701', 'Tobias Crane\n1935 - 1950', 'Oliver Cole\nFriday 13 Nov  11:59 pm'], highlightLast = true) {
  const g = new T.Group()
  box(g, 3.2, 0.14, 2.2, '#1a1c22', 0, 0.07, 0)
  const t = signTex(1024, 680, (c, W, H) => {
    c.fillStyle = '#f6f2e8'; c.fillRect(0, 0, W, H)
    c.fillStyle = '#c8c0b2'; c.fillRect(W / 2 - 4, 0, 8, H)
    c.textAlign = 'left'; c.textBaseline = 'middle'
    entries.forEach((raw, idx) => {
      const col = idx < Math.ceil(entries.length / 2) ? 0 : 1
      const row = idx < Math.ceil(entries.length / 2) ? idx : idx - Math.ceil(entries.length / 2)
      const x = col ? W / 2 + 44 : 44, y = 78 + row * 116
      const lines = String(raw).split('\n')
      const last = highlightLast && idx === entries.length - 1
      c.fillStyle = last ? '#b81d24' : '#18181f'
      c.font = '700 30px Georgia, serif'; c.fillText(lines[0] ?? '', x, y)
      c.font = '600 22px Georgia, serif'; c.fillText(lines[1] ?? '', x, y + 34)
      if (!last) {
        c.strokeStyle = '#c81e28'; c.lineWidth = 6
        c.beginPath(); c.moveTo(x - 8, y + 4); c.lineTo(x + 380, y - 4); c.stroke()
      }
    })
  })
  const pg = new T.Mesh(new T.PlaneGeometry(3.0, 2.0), new T.MeshStandardMaterial({ map: t, roughness: 0.85 }))
  pg.rotation.x = -Math.PI / 2; pg.position.y = 0.15; pg.userData.tex = 'none'; g.add(pg)
  g.userData.carried = true; return g
}

/** Engraved stone tombstone (Ref 1 cemetery). */
export function tombstone(name = 'TOBIAS CRANE', years = '1935 - 1950', quote = 'AGED 15\n"DEATH"') {
  const g = new T.Group()
  box(g, 2.8, 0.5, 1.3, '#8e929b', 0, 0.25, 0, 'stone')
  box(g, 2.3, 3.3, 0.7, '#9ea2ab', 0, 2.15, 0, 'stone')
  const top = new T.Mesh(new T.CylinderGeometry(1.15, 1.15, 0.7, 20, 1, false, 0, Math.PI), mat('#9ea2ab', 0.85))
  top.rotation.set(Math.PI / 2, 0, Math.PI / 2); top.position.set(0, 3.8, 0); top.castShadow = true; top.userData.tex = 'stone'; g.add(top)
  const plaque = board(1.9, 2.6, (c, W, H) => {
    c.fillStyle = '#9ea2ab'; c.fillRect(0, 0, W, H)
    c.fillStyle = '#2d3038'; c.textAlign = 'center'; c.textBaseline = 'middle'
    c.font = '700 48px Georgia, serif'; c.fillText('HERE LIES', W / 2, 220)
    c.font = '800 58px Georgia, serif'; c.fillText(name, W / 2, 310)
    c.font = '600 44px Georgia, serif'; c.fillText(years, W / 2, 400)
    String(quote).split('\n').forEach((l, i) => { c.font = '700 48px Georgia, serif'; c.fillText(l, W / 2, 520 + i * 68) })
  })
  plaque.position.set(0, 2.25, 0.36); g.add(plaque)
  return g
}

/**
 * Cohesive modular Roblox-style set builder.
 * kinds: 'classroom' | 'cafeteria' | 'bedroom' | 'kitchen' | 'station' | 'cemetery' | 'arena' | 'hospital'
 */
export function robloxSet({ kind = 'classroom', at = [300, 0, 0], seed = 1, night = false } = {}) {
  const g = new T.Group(); g.position.set(...at)
  const lights = []
  const addKey = (col, int, x, y, z, shadow = true) => {
    const l = new T.PointLight(col, int, 58, 1.3)
    if (shadow) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.0008; l.shadow.radius = 3 }
    l.position.set(x, y, z); g.add(l); lights.push(l); return l
  }
  const addShell = (W, H, D, wallC, floorC, floorTex = 'planks') => {
    const fl = box(g, W, 0.4, D, floorC, 0, -0.2, 0, floorTex); fl.castShadow = false
    box(g, W, H, 0.4, wallC, 0, H / 2, -D / 2 - 0.2, 'concrete').castShadow = false
    box(g, 0.4, H, D, wallC, -W / 2 - 0.2, H / 2, 0, 'concrete').castShadow = false
    box(g, 0.4, H, D, wallC, W / 2 + 0.2, H / 2, 0, 'concrete').castShadow = false
    const ceil = box(g, W + 0.8, 0.4, D + 0.4, '#f0eee8', 0, H + 0.2, 0); ceil.castShadow = false; ceil.userData.tex = 'none'
    // Wainscoting + baseboard trim
    box(g, W, 0.7, 0.16, '#f4f2ec', 0, 0.35, -D / 2 + 0.05)
    box(g, W, 0.28, 0.16, '#8a6f4e', 0, 4.2, -D / 2 + 0.05)
  }

  if (kind === 'classroom') {
    addShell(28, 13, 22, '#cfd8c8', '#b8b4aa', 'tiles')
    addKey(night ? '#8da6e8' : '#fff6ea', night ? 14 : 36, 0, 11.5, 2, true)
    // Doorway & blue hallway lockers visible in hall (Ref 1 frame_3)
    box(g, 4.4, 8.6, 0.3, '#2b6cb0', 9.5, 4.3, -10.95)
    box(g, 6, 8.6, 4, '#243044', 9.5, 4.3, -13.2)
    for (let i = 0; i < 3; i++) box(g, 1.5, 6.2, 1.2, '#2d5fa8', 7.8 + i * 1.65, 3.1, -13.8)
    // "OUR CLASS" bar chart + art posters
    const chart = board(4.2, 2.6, (c, W, H) => {
      c.fillStyle = '#f8f9fb'; c.fillRect(0, 0, W, H); c.fillStyle = '#22242c'; c.font = '800 54px Montserrat, Arial'; c.textAlign = 'center'; c.fillText('OUR CLASS', W / 2, 74)
      const cols = ['#d8433b', '#f2b233', '#2e9c6a', '#2f7de8', '#9b59b6']; cols.forEach((col, i) => { const bh = 120 + ((i * 73) % 240); c.fillStyle = col; c.fillRect(140 + i * 155, H - 80 - bh, 95, bh) })
    })
    chart.position.set(-7.5, 8.2, -10.95); g.add(chart)
    // Classroom desks with notebooks & blue chairs
    for (const [x, z] of [[-5.5, -2.5], [1.5, -2.5], [-5.5, 3.5], [1.5, 3.5]]) {
      box(g, 3.6, 0.22, 2.2, '#c8a26a', x, 2.55, z, 'planks')
      for (const sx of [-1.5, 1.5]) for (const sz of [-0.9, 0.9]) box(g, 0.16, 2.5, 0.16, '#4a4e58', x + sx, 1.25, z + sz)
      box(g, 1.8, 0.2, 1.6, '#2d72d9', x, 1.45, z + 2.0); box(g, 1.8, 1.7, 0.2, '#2d72d9', x, 2.35, z + 2.75)
      const nb = board(1.5, 1.0, (c, W, H) => {
        c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.fillStyle = '#222'; c.fillRect(W / 2 - 4, 0, 8, H)
        c.font = '700 130px "Comic Sans MS", Arial'; c.textAlign = 'center'; c.fillText('GRIM', W * 0.75, H * 0.6)
      })
      nb.rotation.x = -Math.PI / 2; nb.position.set(x, 2.68, z); g.add(nb)
    }
  } else if (kind === 'bedroom') {
    addShell(24, 12, 20, '#3e5478', '#8f5d38', 'planks')
    addKey(night ? '#6e8cff' : '#ffe8c8', night ? 16 : 34, 0, 10.2, 1.5, true)
    // Bed + striped blanket + wardrobe + posters + digital clock
    box(g, 6.2, 1.3, 9.2, '#4a3525', -6.8, 0.8, -4.4, 'wood')
    box(g, 6.4, 0.75, 6.4, '#243044', -6.8, 1.8, -3.0, 'fabric')
    box(g, 4.4, 0.65, 1.8, '#eceef2', -6.8, 1.8, -7.8, 'fabric')
    box(g, 5.2, 8.8, 2.6, '#9c7852', 7.8, 4.4, -8.2, 'wood')
    box(g, 2.6, 2.4, 2.4, '#6a482c', -1.8, 1.2, -8.2, 'wood')
    const clk = digitalClock('11:58'); clk.position.set(-1.8, 2.4, -8.0); g.add(clk); g.userData.clock = clk
    const p1 = board(3.4, 4.2, (c, W, H) => {
      c.fillStyle = '#0e1424'; c.fillRect(0, 0, W, H); c.fillStyle = '#e87a24'; c.beginPath(); c.arc(W / 2, H * 0.42, 210, 0, 7); c.fill()
      c.fillStyle = '#fff'; c.font = '800 84px Montserrat, Arial'; c.textAlign = 'center'; c.fillText('SPACE', W / 2, H * 0.85)
    }); p1.position.set(-6.8, 7.6, -9.95); g.add(p1)
    const p2 = board(3.4, 4.2, (c, W, H) => {
      c.fillStyle = '#1f6f34'; c.fillRect(0, 0, W, H); c.strokeStyle = '#fff'; c.lineWidth = 42; c.beginPath(); c.arc(W / 2, H * 0.36, 130, 0, 7); c.stroke()
      c.fillStyle = '#fff'; c.font = '800 66px Montserrat, Arial'; c.textAlign = 'center'; c.fillText('SUPER KICK', W / 2, H * 0.78)
    }); p2.position.set(-2.0, 7.6, -9.95); g.add(p2)
  } else if (kind === 'cafeteria') {
    addShell(28, 13, 22, '#e6e4dc', '#9e6c44', 'planks')
    addKey('#fff6e0', 38, 0, 11.2, 0, true)
    // Sneeze-guard counter with warm yellow LED strip + pudding trays (Ref 1 frame_2)
    box(g, 22, 3.2, 3.6, '#b0b4bc', 0, 1.6, -2.5)
    box(g, 22, 0.25, 0.5, '#9ea2aa', 0, 5.6, -1.6)
    const led = new T.Mesh(new T.BoxGeometry(21.6, 0.22, 0.28), new T.MeshStandardMaterial({ color: '#ffdf4d', emissive: '#ffcf24', emissiveIntensity: 2.2 }))
    led.position.set(0, 5.4, -1.6); led.userData.tex = 'none'; g.add(led)
    for (let i = -2; i <= 2; i++) box(g, 1.3, 0.5, 1.1, '#c88c46', i * 1.7, 3.45, -2.5)
  } else if (kind === 'kitchen') {
    addShell(24, 12, 20, '#ebe6d6', '#b88856', 'planks')
    addKey('#ffe8be', 36, 0, 10.2, 1, true)
    box(g, 5.4, 9.2, 4.2, '#b8bec8', -7.2, 4.6, -7.8)
    const cal = wallCalendar('NOVEMBER', 13, 'MY 16TH!'); cal.position.set(-7.2, 6.6, -5.65); g.add(cal)
    box(g, 8.6, 0.3, 4.4, '#9c6e42', 1.5, 2.7, 1.5, 'wood')
    for (const [sx, sz] of [[-2.4, -0.4], [5.4, -0.4], [-2.4, 3.4], [5.4, 3.4]]) box(g, 0.3, 2.6, 0.3, '#6e4a2a', sx, 1.3, sz)
  } else if (kind === 'station') {
    addShell(34, 14, 24, '#7c362e', '#6e6a64', 'concrete')
    addKey('#eef4ff', 36, 0, 12, 2, true)
    box(g, 34, 0.25, 1.8, '#e8ca24', 0, 0.06, 6.4) // tactile yellow platform edge (Ref 1 frame_1)
    const dep = board(11, 3.4, (c, W, H) => {
      c.fillStyle = '#15181e'; c.fillRect(0, 0, W, H); c.fillStyle = '#ffd23f'; c.font = '700 62px "Courier New", monospace'; c.textAlign = 'left'
      c.fillText('16:58  BRIGHTON     On time', 44, 105); c.fillText('17:03  EASTBOURNE   Delayed', 44, 210)
    }); dep.position.set(2, 9.6, -4); g.add(dep)
  } else if (kind === 'cemetery') {
    const fl = box(g, 140, 0.4, 140, '#4e5b46', 0, -0.2, -20, 'grass'); fl.castShadow = false
    const sun = new T.DirectionalLight(night ? '#a4b8f0' : '#d8e2ee', night ? 1.4 : 2.2)
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.position.set(-18, 28, 18); sun.target.position.set(0, 0, -10); g.add(sun, sun.target); lights.push(sun)
    box(g, 5.2, 0.2, 90, '#8a8c94', 0, 0.03, -24, 'cobble').castShadow = false
    const names = [['JOHN HART', '1851 - 1866', 'AGED 15\n"DEATH"'], ['TOBIAS CRANE', '1935 - 1950', 'AGED 15\n"DEATH"'], ['ADA THORNE', '1973 - 1988', 'AGED 15\n"DEATH"']]
    names.forEach(([nm, yr, qt], i) => { const tb = tombstone(nm, yr, qt); tb.position.set(-5.2, 0, -6 - i * 9); tb.rotation.y = 0.28; g.add(tb) })
  } else if (kind === 'arena') {
    const fl = box(g, 120, 0.4, 120, '#8e929c', 0, -0.2, 0, 'cobble'); fl.castShadow = false
    const ring = new T.Mesh(new T.CylinderGeometry(16, 16.5, 2.2, 48), mat('#f2ede2')); ring.position.set(0, 1.1, 0); ring.receiveShadow = true; ring.castShadow = true; g.add(ring)
    const rule = board(22, 22, (c, W, H) => {
      c.fillStyle = '#f2ede2'; c.fillRect(0, 0, W, H)
      c.strokeStyle = '#d82a2a'; c.lineWidth = 44; c.beginPath(); c.arc(W / 2, H / 2, W * 0.44, 0, 7); c.stroke()
      c.fillStyle = '#d82a2a'; c.font = '900 84px Montserrat, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'
      c.fillText('IF YOU LEAVE', W / 2, H * 0.36); c.fillText('THE RING,', W / 2, H * 0.49); c.fillText("YOU'RE OUT", W / 2, H * 0.62)
    })
    rule.rotation.x = -Math.PI / 2; rule.position.set(0, 2.22, 0); g.add(rule)
    // Circular red brick stadium wall
    const wall = new T.Mesh(new T.CylinderGeometry(28, 28, 16, 40, 1, true), mat('#a84634', 0.85))
    wall.material.side = T.DoubleSide; wall.position.set(0, 8, 0); wall.userData.tex = 'brick'; g.add(wall)
    const sun = new T.DirectionalLight('#fff2dc', 2.8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.position.set(-20, 34, 22); g.add(sun); lights.push(sun)
  } else {
    addShell(26, 12, 20, '#e8eef2', '#d2d6dc', 'tiles')
    addKey('#f6fbff', 36, 0, 10.5, 2, true)
    box(g, 6.2, 1.6, 10, '#cfd8e4', -5, 0.8, -3, 'fabric')
  }

  texturize(g)
  g.userData.world = true
  g.userData.setActive = (on) => { for (const l of lights) l.visible = on }
  ;(globalThis.FK_PLACES ??= []).push({ build: `set:${kind}`, theme: night ? 'night' : 'day', seed, models: [] })
  return { root: g, kind, setActive: g.userData.setActive }
}
