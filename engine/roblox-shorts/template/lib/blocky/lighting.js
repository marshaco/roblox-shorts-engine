// Lighting presets: one call per frame picks the look for where the camera is. Faces stay readable in every preset:
// night is a moonlit blue with a soft fill from the camera side, never a black frame with a few bright windows.
//
//   const L = lighting(scene, { world: w })        // in create(); uses the world's sky light and sun if it has them
//   L.set('night', { at: [x, 0, z] })               // in update(), every frame (deterministic)
//
// Presets: day, overcast, evening, night, interior (home), shop, party. The validator's exposure check (render.mjs
// stills) measures the faces this produces.
import { T, D } from './core.js'

export const LIGHT_PRESETS = {
  //          hemi sky / ground / I        sun colour / I / angle            fill I   exposure env   background  fog colour / near / far         sky shown
  day:       { hemi: ['#d6e4ff', '#a8b39a', 1.65], sun: ['#fff1dc', 3.4, [-30, 30, 22]], fill: 0.35, exp: 1.0,  env: 0.3,  bg: null,      fog: [null, 140, 620], sky: true },
  overcast:  { hemi: ['#dfe4ea', '#9aa39a', 2.5],  sun: ['#e8ecf2', 0.9, [-20, 40, 10]], fill: 0.4,  exp: 1.0,  env: 0.32, bg: '#b9c2cc', fog: ['#c3cad2', 60, 320], sky: false },
  evening:   { hemi: ['#ffd9c4', '#7c6a70', 1.5],  sun: ['#ffb37a', 2.6, [-40, 14, 22]], fill: 0.45, exp: 1.02, env: 0.22, bg: '#e9b9a6', fog: ['#e7b7a6', 70, 360], sky: false, top: '#9b8fc9' },
  night:     { hemi: ['#7f93e0', '#2a3150', 1.35], sun: ['#aebcff', 0.95, [-20, 34, 18]], fill: 0.62, exp: 1.12, env: 0.12, bg: '#111a38', fog: ['#141d3e', 45, 230], sky: false, top: '#0a1030', lamps: true },
  interior:  { hemi: ['#fff1de', '#8a7056', 1.35], sun: null, fill: 0.4, exp: 1.04, env: 0.28, bg: '#2a2622', fog: ['#2a2622', 80, 400], sky: false },
  shop:      { hemi: ['#f4f8ff', '#9aa0a8', 1.7],  sun: null, fill: 0.35, exp: 1.0,  env: 0.3,  bg: '#2a2c30', fog: ['#2a2c30', 80, 400], sky: false },
  // the overcast suburb (episode 003 v2): a lavender-grey sky, strong even sky light, a weak sun for soft shadows, light haze
  suburb:    { hemi: ['#f1eef8', '#8d9a7c', 2.3], sun: ['#fff1e0', 1.6, [-40, 70, 30]], fill: 0.45, exp: 1.0, env: 0.35, bg: '#d6d2df', fog: ['#cdc9d8', 220, 1500], sky: false, top: '#9a97b8', tone: 'agx', toneExposure: 1.05 },
  suburbDusk:{ hemi: ['#ffe6d6', '#8a7f70', 2.0], sun: ['#ffc290', 1.7, [-60, 40, 30]], fill: 0.5, exp: 1.0, env: 0.3, bg: '#f0c7b4', fog: ['#e6bfae', 220, 1400], sky: false, top: '#8f87b8', tone: 'agx', toneExposure: 1.15, lamps: true },
  suburbHome:{ hemi: ['#fff1de', '#8a7056', 1.5], sun: null, fill: 0.45, exp: 1.04, env: 0.3, bg: '#2a2622', fog: ['#2a2622', 80, 400], sky: false, tone: 'agx', toneExposure: 1.2 },
  party:     { hemi: ['#b48cff', '#3a2050', 1.0],  sun: ['#c9a8ff', 0.6, [-20, 30, 10]], fill: 0.55, exp: 1.1, env: 0.14, bg: '#1d1238', fog: ['#22143e', 40, 220], sky: false, top: '#140a2a', party: true },
}

export function lighting(scene, { world } = {}) {
  const own = new T.Group(); own.name = 'lighting'; scene.add(own)
  const hemi = world?.hemi ?? (() => { const h = new T.HemisphereLight('#ffffff', '#888888', 1); own.add(h); return h })()
  const sun = world?.sun ?? (() => { const s = new T.DirectionalLight('#ffffff', 1); s.castShadow = true; s.shadow.mapSize.set(4096, 4096); s.shadow.radius = 6; s.shadow.bias = -0.0005; s.shadow.normalBias = 0.02; Object.assign(s.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 160 }); own.add(s, s.target); return s })()
  if (sun.shadow) sun.shadow.radius = 7   // soft-edged shadows: the game's look, not a hard noon
  const fill = new T.DirectionalLight('#ffffff', 0); fill.castShadow = false; own.add(fill, fill.target)
  const party = ['#ff4fd8', '#3fd2ff', '#ffd23a'].map((c) => { const l = new T.PointLight(c, 0, 30, 1.6); own.add(l); return l })
  const lampLights = [0, 1, 2].map(() => { const l = new T.PointLight('#ffd9a0', 0, 30, 1.5); own.add(l); return l })
  // the sky things to hide when the preset brings its own background (the day dome, clouds, the sun glow)
  const sky = []; scene.traverse((o) => { if (o.isMesh && (o.geometry?.parameters?.radius === 400 || (o.material?.fog === false && o.material?.transparent))) sky.push([o, o.visible]) })
  const lamps = []; scene.traverse((o) => { if (o.isMesh && o.material?.emissive && o.material.emissiveIntensity > 0.5 && o.geometry?.parameters?.height < 0.6 && o.getWorldPosition(new T.Vector3()).y > 6) lamps.push(o) })
  const fogBase = scene.fog ? { c: scene.fog.color.clone(), near: scene.fog.near, far: scene.fog.far } : null
  let bgCol = new T.Color()
  const bg0 = scene.background, grads = {}
  /** A vertical sky gradient (top colour to the horizon colour) for presets that hide the day sky. */
  const gradient = (top, low) => { const k = top + low; if (grads[k]) return grads[k]; const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d'), lg = g.createLinearGradient(0, 0, 0, 256); lg.addColorStop(0, top); lg.addColorStop(0.75, low); lg.addColorStop(1, low); g.fillStyle = lg; g.fillRect(0, 0, 4, 256); const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; return (grads[k] = tx) }

  const L = {
    hemi, sun, fill, preset: null,
    /** Apply a preset for this frame. at: where the action is (the sun's shadow box and the lamps follow it). k: 0..1 blend toward the preset from day (dusk falling). */
    set(name, { at = [0, 0, 0], camera, lampsAt, map = false, shadowBox } = {}) {   // shadowBox: half-size of the sun's shadow area (default 34; aerials need more)   // map: a top-down Map View (no distance haze)
      const P = LIGHT_PRESETS[name]; if (!P) throw new Error(`lighting: unknown preset "${name}" (${Object.keys(LIGHT_PRESETS).join(', ')})`)
      L.preset = name
      if (sun.shadow?.camera) { const sb = shadowBox ?? 34, c = sun.shadow.camera; if (c.right !== sb) { Object.assign(c, { left: -sb, right: sb, top: sb, bottom: -sb, far: Math.max(160, Math.max(1, sb / 40) * 120 + sb * 2.5) }); c.updateProjectionMatrix() } }
      hemi.color.set(P.hemi[0]); hemi.groundColor.set(P.hemi[1]); hemi.intensity = P.hemi[2]
      if (P.sun) { sun.visible = true; sun.color.set(P.sun[0]); sun.intensity = P.sun[1]; const o = P.sun[2], ks = Math.max(1, (shadowBox ?? 34) / 40); sun.position.set(at[0] + o[0] * ks, at[1] + o[1] * ks, at[2] + o[2] * ks); sun.target.position.set(...at); sun.target.updateMatrixWorld() }
      else { sun.intensity = 0 }
      // the fill: a soft, shadowless light from behind the camera, so faces toward the lens are never in the dark
      const cam = camera ?? scene.userData.camera
      if (cam) { const p = cam.position, f = new T.Vector3(); cam.getWorldDirection(f); fill.position.set(p.x - f.x * 4, p.y + 6, p.z - f.z * 4); fill.target.position.set(p.x + f.x * 12, p.y - 2, p.z + f.z * 12); fill.target.updateMatrixWorld() }
      fill.intensity = P.fill; fill.color.set(name === 'night' ? '#c9d6ff' : name === 'party' ? '#f0d0ff' : name === 'evening' ? '#ffe1cc' : '#ffffff')
      if (scene.fog) { if (P.fog[0]) scene.fog.color.set(P.fog[0]); else if (fogBase) scene.fog.color.copy(fogBase.c); scene.fog.near = map ? 3000 : P.fog[1]; scene.fog.far = map ? 4000 : P.fog[2] }
      for (const [o, v] of sky) o.visible = P.sky ? v : false
      scene.background = P.sky ? bg0 : P.bg ? gradient(P.top ?? P.bg, P.bg) : bg0   // never a black sky
      scene.userData.look = { exposure: P.exp, env: P.env, background: P.bg ? bgCol.set(P.bg) : null, top: P.top ?? null, tone: P.tone, toneExposure: P.toneExposure }
      for (const m of lamps) m.material.emissiveIntensity = P.lamps ? 2.4 : m.material.emissiveIntensity
      // real light from the street lamps nearest the action at night
      const spots = lampsAt ?? (P.lamps ? nearestLamps(at) : [])
      lampLights.forEach((l, i) => { const s = spots[i]; l.intensity = s ? 38 : 0; if (s) l.position.set(s[0], s[1] - 0.6, s[2]) })
      party.forEach((l, i) => { l.intensity = P.party ? 40 : 0; if (P.party) { const a = (i / 3) * Math.PI * 2; l.position.set(at[0] + Math.sin(a) * 7, 7, at[2] + Math.cos(a) * 7) } })
      return L
    },
  }
  function nearestLamps(at) { const v = new T.Vector3(); return lamps.map((m) => m.getWorldPosition(v).toArray()).sort((a, b) => Math.hypot(a[0] - at[0], a[2] - at[2]) - Math.hypot(b[0] - at[0], b[2] - at[2])).filter((p) => Math.hypot(p[0] - at[0], p[2] - at[2]) < 40).slice(0, 3) }
  scene.userData.lighting = L
  return L
}
void D
