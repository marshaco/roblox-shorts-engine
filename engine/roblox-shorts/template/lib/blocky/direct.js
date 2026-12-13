// Directing helpers (Phase D + E + H):
// Explicit camera motion modes (no forced robotic drift), tracking/curve rigs,
// opt-in grounded acting, knockback/cartoon deformation, and unified reference overlays.
import { T, D, cl } from './core.js'
import { clearSpot, camClear, navPath, along, groundAt, ballistic } from './game.js'
import { burstAt, resetBursts } from './burst.js'
import { act, smooth, unclip } from './act.js'
import { mouthAt } from './lipsync.js'
import { report, banner } from './check.js'
import { loadSurfaces } from './places.js'
import { drawWhip } from './fx.js'
import { drawReferenceCaptions, drawNameTags, drawHudCounters, drawComicCallouts, drawPollCard } from './overlays.js'

export async function loadFonts() {
  for (const [w, f] of [['600', 'SemiBold'], ['700', 'Bold']]) {
    const ff = new FontFace('Montserrat', `url(/fonts/Montserrat-${f}.ttf)`, { weight: w })
    await ff.load(); document.fonts.add(ff)
  }
  await loadSurfaces()
}

export const mat = (color, rough = 0.8) => new T.MeshStandardMaterial({ color, roughness: rough })
export function box(parent, w, h, d, color, x, y, z) {
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat(color))
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m
}
export function sign(text, w, h, bg = '#111', fg = '#fff', size = 90) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round((1024 * h) / w)
  const g = c.getContext('2d'), lines = String(text).split('\n')
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height)
  const fits = () => { g.font = `700 ${size}px Montserrat, sans-serif`; return lines.every((l) => g.measureText(l).width <= c.width * 0.9) && lines.length * size * 1.2 <= c.height * 0.92 }
  while (!fits() && size > 12) size -= 4
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'
  lines.forEach((l, i) => g.fillText(l, c.width / 2, c.height / 2 + (i - (lines.length - 1) / 2) * size * 1.2))
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace
  return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t }))
}

function onTheSpot(cast, t, shot) {
  const seen = (window.FK_WALK ??= {}), out = []
  for (const c of cast) {
    if (!c.root.visible || !c.walking || c.treadmill) continue
    const p = c.root.position, prev = seen[c.name]; seen[c.name] = { t, shot, x: p.x, z: p.z }
    if (prev && prev.shot === shot && t > prev.t && t - prev.t < 0.1 && Math.hypot(p.x - prev.x, p.z - prev.z) / (t - prev.t) < 0.4)
      out.push(`CLIP: ${c.name} walks on the spot (use d.walk)`)
  }
  return out
}

let _b2, _fr, _pm
function vehicleClips(scene, cast, camera) {
  if (!scene) return []
  _b2 ??= new T.Box3(); _fr ??= new T.Frustum(); _pm ??= new T.Matrix4()
  camera.updateMatrixWorld(); _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _fr.setFromProjectionMatrix(_pm)
  const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true }
  const cars = []; scene.traverse((o) => { if (o.userData.vehicle && shown(o)) { const b = new T.Box3().setFromObject(o); b.expandByScalar(-0.25); if (_fr.intersectsBox(b)) cars.push([o, b]) } })
  const out = []
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) if (cars[i][1].intersectsBox(cars[j][1])) out.push(`CLIP: ${cars[i][0].userData.vehicle} and ${cars[j][0].userData.vehicle} intersect`)
    for (const c of cast) { if (!c.root.visible || c.riding) continue; for (const k of ['torso', 'legL', 'legR']) { const pt = c.parts[k]; if (!pt) continue; _b2.setFromObject(pt); if (cars[i][1].intersectsBox(_b2)) { out.push(`CLIP: ${c.name} is inside ${cars[i][0].userData.vehicle}`); break } } }
  }
  return out
}

function propClips(scene, cast) {
  if (!scene) return []
  scene.updateMatrixWorld(true)
  const inside = (o, key) => { for (let p = o; p; p = p.parent) if (p.userData[key]) return p; return null }
  const shown = (o) => { for (let p = o; p; p = p.parent) if (p.visible === false) return false; return true }
  const keep = (o) => o.isMesh && shown(o) && !inside(o, 'carried') && !(o.material?.transparent && o.material?.depthWrite === false) && !inside(o, 'photoTree') && !inside(o, 'vehicle') && !inside(o, 'skyDome') && !inside(o, 'shell') && !cast.some((c) => inside(o, 'castRoot') === c.root)
  const boxOf = (o) => { const b = new T.Box3().setFromObject(o), sz = b.getSize(new T.Vector3()); return sz.y > 0.5 && b.max.y > 0.4 && b.min.y < 4 && sz.x < 80 && sz.z < 80 ? b.expandByScalar(-0.12) : null }
  if (!scene.userData.solids) { const list = []; scene.traverse((o) => { if (keep(o) && inside(o, 'world') && (!inside(o, 'model') || inside(o, 'fixed'))) { const b = boxOf(o); if (b) list.push([b, o.userData.tex && o.userData.tex !== 'none' ? o.userData.tex : 'set']) } }); scene.userData.solids = list }
  const live = []; scene.traverse((o) => { if (keep(o) && inside(o, 'model') && !inside(o, 'fixed')) { const b = boxOf(o); if (b) live.push([b, `the ${inside(o, 'model').userData.model}`]) } })
  const out = [], pb = new T.Box3()
  for (const c of cast) {
    if (!c.root.visible || c.touching || c.riding || c.airborne || c.deformed) continue
    for (const k of ['torso', 'legL', 'legR']) {
      const pt = c.parts[k]; if (!pt) continue; pb.setFromObject(pt).expandByScalar(-0.1)
      const hit = scene.userData.solids.find(([b]) => b.intersectsBox(pb)) ?? live.find(([b]) => b.intersectsBox(pb))
      if (hit) { out.push(`CLIP: ${c.name} stands inside ${hit[1]}`); break }
    }
  }
  return out
}

// Gait: stride length matches the distance travelled, so planted feet don't skate. Cadence rises with speed;
// the leg swing is whatever angle makes one step cover the ground the body moved (leg = 2 studs at scale 1).
const ease3 = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2)
export function gait(c, speed) {
  const s = c.root.scale.x, leg = 2 * s, f = Math.min(3.2, 1.25 + 0.2 * speed) /* steps a second */, stride = speed / f
  const amp = Math.max(14, Math.min(48, (Math.asin(Math.min(0.85, stride / (2 * leg))) * 180) / Math.PI))
  return { amp, phase: (dist) => (Math.PI * dist) / stride }
}
function sitBlend(c, stand, seat, seatY, turn, k, face, kneeBend) {
  const s = c.root.scale.x, x = stand[0] + (seat[0] - stand[0]) * Math.min(1, k * 1.6), z = stand[1] + (seat[1] - stand[1]) * Math.min(1, k * 1.6)
  c.root.visible = true; c.root.position.set(x, (seatY - 2.45 * s) * k, z); c.root.rotation.y = D(turn); c.setFace(face)
  c.pose({ legL: [90 * k, 4 * k], legR: [90 * k, 4 * k], kneeL: kneeBend * k, kneeR: kneeBend * k, torso: [22 * Math.sin(Math.PI * k), 0, 0] })
  if (k > 0.02) { c.touching = true; c.airborne = true } if (k > 0.98) c.sitting = true
  return c
}

export function direct(env, cast) {
  const { camera, state, globalT: t, raw, words, index = 0 } = env, lineStart = t - raw
  const log = (window.FK_EVENTS = [])
  for (const c of cast) {
    c.root.userData.castRoot = true; c.touching = false; c.standOn = 0; c.talking = false
    c.allowSelf = false; c.deformed = false; c.contactWith = null; c.emote = null
    c.root.scale.setScalar(c.root.scale.x); c.root.visible = false; c.root.rotation.set(0, 0, 0)
    c.airborne = false; c.walking = false; c.standing = true; c.speak(null)
    c.pose({ legL: [0, 0], legR: [0, 0], kneeL: 0, kneeR: 0, elbowL: 0, elbowR: 0, torso: [0, 0, 0] })
    c.deform?.({}); c.idle(t); c.posed = {}; c.emoting = null; c.sitting = false; c.still = false
  }
  resetBursts(env.scene)
  state.alive = []; state.shakes = []; state.allowEmpty = false; state.framing = []
  state.insert = null; state.big = null; state.dof = null; state.look = [0, 0, 0]; state.tone = 'none'
  state.screenBlur = 0; state.whip = null; state.nameTags = []; state.hudCounters = []; state.comicCallouts = []; state.pollCard = null

  const bare = (w) => w.toLowerCase().replace(/[^a-z0-9]/g, '')
  const speaking = words.some((w) => raw >= w.start - 0.06 && raw < w.end + 0.06)

  const d = {
    u: raw, n: 0, t0: 0, free: false, drift: false,

    show(c, x, y, z, ry = 0, face = 'neutral') {
      c.root.visible = true; c.root.position.set(x, y, z); c.root.rotation.y = D(ry); c.setFace(face); return c
    },
    emote(c, kind) { c.emote = kind; return c },
    contact(a, b) {
      (a.contactWith ??= new Set()).add(b.name)
      ;(b.contactWith ??= new Set()).add(a.name)
    },
    deform(c, opts) { c.deformed = true; c.deform?.(opts); return c },

    walk(c, x, y, z, ry = 0, face = 'neutral', speed = 2.4) {
      const a = D(ry), s = speed * d.u, run = Math.min(1, Math.max(0, (speed - 2.8) / 2.2))
      d.show(c, x + Math.sin(a) * s, y, z + Math.cos(a) * s, ry, face)
      const g = gait(c, speed); c.walk(g.phase(s), g.amp, run); return c
    },
    walkTo(c, from, to, face = 'neutral', speed = 2.4, y = 0, delay = 0) {
      const s = c.root.scale.x, route = navPath(env.scene, from[0], from[1], to[0], to[1], s, y)
      const dist = speed * Math.max(0, d.u - delay), p = along(route, dist)
      d.show(c, p.x, y, p.z, (p.yaw * 180) / Math.PI, face)
      if (!p.done && d.u > delay) { const g = gait(c, speed), run = Math.min(1, Math.max(0, (speed - 2.8) / 2.2)); c.walk(g.phase(dist), g.amp, run) }
      return { arrived: p.done }
    },
    /** Sit down onto a seat (k goes 0 -> 1 over dur seconds from `at`): steps from the standing spot to the seat, bends and lowers. standUp is the reverse. */
    sitDown(c, from, seat, seatY, turn = 0, at = 0, dur = 0.8, face = 'neutral', kneeBend = 82) { return sitBlend(c, from, seat, seatY, turn, ease3(cl((t - d.when(at)) / dur)), face, kneeBend) },
    standUp(c, seat, to, seatY, turn = 0, at = 0, dur = 0.7, face = 'neutral', kneeBend = 82) { return sitBlend(c, to, seat, seatY, turn, 1 - ease3(cl((t - d.when(at)) / dur)), face, kneeBend) },
    /** Reach down/forward to pick something up or press it (k 0..1, call after show). side 'R' | 'L' | 'both'. */
    reach(c, k, side = 'R', low = 1) {
      const arm = [60 + 25 * low * k, 4], p = { torso: [28 * low * k, 0, 0], head: [18 * k, 0, 0] }
      if (side !== 'L') p.armR = arm; if (side !== 'R') p.armL = arm
      c.pose({ ...p, kneeL: 22 * low * k, kneeR: 22 * low * k }); return c
    },
    /** Turn the head (and a little of the torso past 45 degrees) toward a person or an [x, z] spot. */
    lookAt(c, target, amt = 1) {
      const p = target?.root ? target.root.position : { x: target[0], z: target[1] }, r = c.root.position
      let yaw = Math.atan2(p.x - r.x, p.z - r.z) - c.root.rotation.y; yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw))
      const deg = Math.max(-80, Math.min(80, (yaw * 180) / Math.PI)) * amt, head = Math.max(-50, Math.min(50, deg))
      c.pose({ head: [0, head, 0], torso: [0, deg - head, 0] }); return c
    },
    /** An eased turn on the spot from one heading to another (degrees), starting at `at`, over dur seconds. */
    turn(c, from, to, at = 0, dur = 0.45) { const k = ease3(cl((t - d.when(at)) / dur)); let dl = ((to - from + 540) % 360) - 180; c.root.rotation.y = D(from + dl * k); if (k > 0 && k < 1) c.pose({ legL: [Math.sin(k * Math.PI * 2) * 10, 0], legR: [-Math.sin(k * Math.PI * 2) * 10, 0] }); return c },

    noDrift() { d.drift = false },
    camFree(pos, look, fov = 44, dof, opts) { d.free = true; d.cam(pos, look, fov, dof, opts); d.free = false },
    cam(pos, look, fov = 44, dof, opts = {}) {
      if (!d.free && env.scene) {
        const key = `${index}:${d.n}:${pos.map((v) => v.toFixed(1)).join(',')}`, cc = (state.camClearCache ??= {})
        if (!(key in cc)) { const q = camClear(env.scene, pos, look); cc[key] = q === pos ? null : [q[0] - pos[0], q[1] - pos[1], q[2] - pos[2]] }
        const off = cc[key]; if (off) pos = [pos[0] + off[0], pos[1] + off[1], pos[2] + off[2]]
      }
      // Explicit camera motion mode (default 'static' unless move:'push'|'pull'|'handheld'|'orbit' or legacy drift requested)
      const move = opts.move ?? (d.drift ? 'push' : 'static')
      const u = Math.max(0, d.u)
      if (!state.insert && move !== 'static') {
        const e = 1 - Math.exp(-u / (opts.tau ?? 1.8))
        const dx = pos[0] - look[0], dz = pos[2] - look[2]
        if (move === 'push') {
          const push = 1 - (opts.amt ?? 0.14) * e
          pos = [look[0] + dx * push, look[1] + (pos[1] - look[1]) * push, look[2] + dz * push]
        } else if (move === 'pull') {
          const pull = 1 + (opts.amt ?? 0.15) * e
          pos = [look[0] + dx * pull, look[1] + (pos[1] - look[1]) * pull, look[2] + dz * pull]
        } else if (move === 'orbit') {
          const a = (opts.side ?? 1) * (opts.amt ?? 0.12) * e, ca = Math.cos(a), sa = Math.sin(a)
          pos = [look[0] + dx * ca - dz * sa, pos[1], look[2] + dx * sa + dz * ca]
        } else if (move === 'arc') {
          const a = (opts.side ?? 1) * (opts.amt ?? 0.14) * e, ca = Math.cos(a), sa = Math.sin(a), push = 1 - (opts.push ?? 0.12) * e
          pos = [look[0] + (dx * ca - dz * sa) * push, look[1] + (pos[1] - look[1]) * push + (opts.dy ?? 0.4) * e, look[2] + (dx * sa + dz * ca) * push]
        } else if (move === 'crane') {
          const push = 1 - (opts.amt ?? 0.08) * e
          pos = [look[0] + dx * push, pos[1] + (opts.dy ?? 1.6) * e, look[2] + dz * push]
        } else if (move === 'truck') {
          pos = [pos[0] + (opts.dx ?? 2.2) * e, pos[1], pos[2] + (opts.dz ?? 0) * e]
          look = [look[0] + (opts.dx ?? 2.2) * e * 0.7, look[1], look[2] + (opts.dz ?? 0) * e * 0.7]
        } else if (move === 'handheld') {
          const amp = opts.amt ?? 0.09
          pos = [pos[0] + Math.sin(t * 2.4) * amp, pos[1] + Math.sin(t * 3.2 + 1) * amp * 0.65, pos[2]]
        }
      }
      if (dof === undefined) { const dd = Math.hypot(pos[0] - look[0], pos[1] - look[1], pos[2] - look[2]); dof = dd < 18 ? dd : null }
      camera.fov = fov; camera.near = camera.userData.clip?.[0] ?? 0.1; camera.far = camera.userData.clip?.[1] ?? 900; camera.updateProjectionMatrix()   // a scene may set camera.userData.clip = [near, far] (big worlds)
      camera.position.set(...pos); camera.lookAt(...look)
      if (opts.roll) camera.rotateZ(D(opts.roll))
      state.dof = dof; state.look = look
    },
    /** Smooth dolly/pan/zoom-punch from A to B over `dur` seconds of sub-shot time d.u. */
    camCurve(posA, posB, lookA, lookB, { fovA = 44, fovB = 44, rollA = 0, rollB = 0, dur = 1.2, dof } = {}) {
      const k = cl(d.u / Math.max(0.05, dur)), e = k * k * (3 - 2 * k)
      const mix = (a, b) => [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e]
      d.cam(mix(posA, posB), mix(lookA, lookB), fovA + (fovB - fovA) * e, dof, { move: 'static', roll: rollA + (rollB - rollA) * e })
    },
    /** Multi-waypoint Catmull-Rom choreographed camera spline (pos, look, fov, roll). */
    camSpline(waypoints, { dur = 3.0, dof } = {}) {
      const k = cl(d.u / Math.max(0.05, dur)), e = k * k * (3 - 2 * k)
      const pCurve = new T.CatmullRomCurve3(waypoints.map((w) => new T.Vector3(...w.pos)))
      const lCurve = new T.CatmullRomCurve3(waypoints.map((w) => new T.Vector3(...w.look)))
      const p = pCurve.getPoint(e), l = lCurve.getPoint(e)
      const idx = e * (waypoints.length - 1), i0 = Math.floor(idx), i1 = Math.min(waypoints.length - 1, i0 + 1), f = idx - i0
      const fov = (waypoints[i0].fov ?? 44) * (1 - f) + (waypoints[i1].fov ?? 44) * f
      const roll = (waypoints[i0].roll ?? 0) * (1 - f) + (waypoints[i1].roll ?? 0) * f
      d.cam([p.x, p.y, p.z], [l.x, l.y, l.z], fov, dof, { move: 'static', roll })
    },
    /** Follow a character dynamically with fixed local offset (dolly tracking shot). */
    track(c, offset = [0, 4.6, 8], lookOffset = [0, 3.8, 0], { fov = 44, dof } = {}) {
      const p = c.root.position
      d.cam([p.x + offset[0], p.y + offset[1], p.z + offset[2]], [p.x + lookOffset[0], p.y + lookOffset[1], p.z + lookOffset[2]], fov, dof, { move: 'static' })
    },
    whip(dir = 1, dur = 0.16) { state.whip = { dir, dur, u: d.u } },
    focusProp() { state.allowEmpty = true },

    closeUp(c, { side = 0, tight = 1, low = 0, lens = 38, move = 'static', roll = 0 } = {}) {
      const s = c.root.scale.x, p = c.root.position, a = c.root.rotation.y + D(side)
      const dist = 7.2 * s * tight, fy = p.y + 4.45 * s
      d.cam([p.x + Math.sin(a) * dist, fy + 0.15 * s + low, p.z + Math.cos(a) * dist], [p.x, fy - 0.65 * s * tight, p.z], lens, dist, { move, roll })
    },
    shot(kind, c, { side = 0, at: other, with: pal, lens, move = 'static', roll = 0, amt, dy } = {}) {
      const s = c.root.scale.x, p = c.root.position, a = c.root.rotation.y + D(side), head = p.y + 4.45 * s
      const around = (dist, h, lookY, fov) => d.cam([p.x + Math.sin(a) * dist, h, p.z + Math.cos(a) * dist], [p.x, lookY, p.z], lens ?? fov, dist, { move, roll, amt, dy, side })
      if (kind === 'face') return d.closeUp(c, { side, tight: 0.95, move })
      if (kind === 'medium') return around(11 * s, head - 0.2 * s, head - 1.1 * s, 42)
      if (kind === 'wide') return around(19 * s, p.y + 4.2 * s, p.y + 2.8 * s, 50)
      if (kind === 'low') return around(9 * s, p.y + 1.1 * s, head - 0.3 * s, 46)
      if (kind === 'top') return d.cam([p.x + Math.sin(a) * 2 * s, p.y + 15 * s, p.z + Math.cos(a) * 2 * s], [p.x, p.y + 1.5 * s, p.z], lens ?? 46, 15 * s, { move })
      if (kind === 'ots' && other) {
        const q = other.root.position, qs = other.root.scale.x, dx = p.x - q.x, dz = p.z - q.z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L
        return d.cam([p.x + ux * 3.2 * s - uz * 1.4 * s, head + 0.4 * s, p.z + uz * 3.2 * s + ux * 1.4 * s], [q.x, q.y + 4.3 * qs, q.z], lens ?? 42, L + 3.2 * s, { move })
      }
      if (kind === 'two' && pal) {
        const q = pal.root.position, mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2, sep = Math.hypot(p.x - q.x, p.z - q.z)
        const dist = Math.max(10, sep * 2.1) * s, aa = Math.atan2(q.x - p.x, q.z - p.z) + Math.PI / 2 + D(side)
        return d.cam([mx + Math.sin(aa) * dist, head - 0.4 * s, mz + Math.cos(aa) * dist], [mx, head - 1.2 * s, mz], lens ?? 46, dist, { move })
      }
      throw new Error(`d.shot: unknown kind "${kind}"`)
    },

    fall(c, o = {}) {
      const t0 = typeof o.at === 'object' ? o.at.global : lineStart + (typeof o.at === 'string' ? d.at(o.at) : o.at ?? 0), tt = t - t0
      const key = `fall:${c.name}:${t0.toFixed(2)}:${o.x},${o.y0},${o.z},${o.vx ?? 0},${o.vz ?? 0}`, cache = (state.fallCache ??= {})
      if (!(key in cache)) {
        let landY = o.landY ?? groundAt(env.scene, o.x, o.z, (o.y0 ?? 0) - 0.05)
        if (o.landY === undefined && (o.vx || o.vz)) { const m = ballistic(1e3, { ...o, landY }); landY = groundAt(env.scene, m.x, m.z, (o.y0 ?? 0) - 0.05) }
        cache[key] = landY
      }
      const m = ballistic(Math.max(0, tt), { ...o, landY: cache[key] }), [fa, fl, fafter] = o.faces ?? ['scream', 'dizzy', 'happy']
      if ((o.vy ?? 0) > 1 && tt < 0 && tt > -0.18) {
        const w = 1 + tt / 0.18, k = Math.sin(w * Math.PI / 2)
        d.show(c, o.x, o.y0 ?? 0, o.z, o.turn ?? 0, (o.faces ?? [])[0] ?? 'determined'); c.touching = true
        c.pose({ armL: [-28 * k, 10], armR: [-28 * k, 10], torso: [14 * k, 0, 0], head: [-8 * k, 0, 0] }); c.root.scale.y = c.root.scale.x * (1 - 0.13 * k); return m
      }
      if (tt >= 0) d.auto('swoosh', t0, `${key}:go`, -8)
      if (m.landed) d.auto('pop', t - m.after, `${key}:land`, -2)
      if (m.landed) burstAt(env.scene, 'puff', m.after, [m.x, cache[key] + 0.3, m.z], { size: Math.min(2.4, 0.9 + ((o.y0 ?? 0) - cache[key]) * 0.08), seed: 11 })
      d.show(c, m.x, m.y, m.z, o.turn ?? 0, !m.landed ? fa : m.after < 0.5 ? fl : fafter)
      c.airborne = m.air; c.touching = true; if (m.landed && !m.air && cache[key] > 0.05) c.standOn = cache[key]
      ;(state.alive ??= []).push({ c, m, tt, drop: (o.y0 ?? 0) - cache[key] })
      if (m.air) c.pose({ armL: [170, 12], armR: [170, 12], legL: [Math.sin(t * 14) * 25, 4], legR: [-Math.sin(t * 14) * 25, 4] })
      if (m.squash) c.root.scale.y = c.root.scale.x * (1 - m.squash)
      return m
    },
    jump(c, from, to, at = 0, { height = 3, g = 60, turn, faces, dur } = {}) {
      if (to[1] == null) to = [to[0], groundAt(env.scene, to[0], to[2]), to[2]]
      const peak = Math.max(from[1], to[1]) + height
      const vy = dur ? (to[1] - from[1]) / dur + (g * dur) / 2 : Math.sqrt(2 * g * (peak - from[1]))
      const tl = dur ?? (vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * (from[1] - to[1])))) / g
      return d.fall(c, { x: from[0], y0: from[1], z: from[2], vx: (to[0] - from[0]) / tl, vz: (to[2] - from[2]) / tl, vy, g, at, landY: to[1], turn: turn ?? (Math.atan2(to[0] - from[0], to[2] - from[2]) * 180) / Math.PI, faces: faces ?? ['happy', 'grin', 'happy'] })
    },
    /** Horizontal launch/knockback + flat-on-back landing (Ref 2 Vantor, Ref 3 Brody/Newt). */
    knockback(c, { from = [0, 0, 0], dir = [0, -1], dist = 10, height = 3.5, at = 0, turn = 0, faces = ['shock', 'dizzy', 'dizzy'] } = {}) {
      const L = Math.hypot(dir[0], dir[1]) || 1, ux = dir[0] / L, uz = dir[1] / L
      const m = d.jump(c, from, [from[0] + ux * dist, from[1], from[2] + uz * dist], at, { height, turn, faces })
      const a = t - d.when(at)
      if (a > 0) {
        c.deformed = true
        c.root.rotation.x = m.landed ? -Math.PI / 2 : -Math.min(Math.PI / 2, a * 4.5)
        if (m.landed) c.root.position.y = (from[1] ?? 0) + 0.55 * c.root.scale.x
      }
      return m
    },

    insert(kind, text, opts = {}) { state.insert = { kind, text, u: d.u, ...opts }; d.auto('click', t - d.u, `insert:${kind}:${text}`) },
    auto(name, atG, key, gain = 0) { if (atG < 1e8) log.push({ kind: 'sfx', key: `auto:${key}`, at: atG, name, gain, pitch: 0, what: key }) },
    sit(c, x, y, z, turn = 0, face = 'neutral', kneeBend = 82) {
      d.show(c, x, y - 2.45 * c.root.scale.x, z, turn, face)
      c.pose({ legL: [90, 4], legR: [90, 4], kneeL: kneeBend, kneeR: kneeBend }); c.touching = true; c.airborne = true; c.sitting = true; return c
    },
    still(c) { c.still = true },
    when(at) { return typeof at === 'object' && at ? at.global : lineStart + (typeof at === 'string' ? d.at(at) : at ?? 0) },
    burst(kind, at, pos, opts = {}) {
      const g = d.when(at); burstAt(env.scene, kind, t - g, pos, opts)
      if (t >= g) d.auto({ sparkle: 'sparkle', puff: 'pop', debris: 'drop', notes: 'pop', feathers: 'swoosh', confetti: 'pop' }[kind] ?? 'pop', g, `burst:${kind}:${g.toFixed(2)}`, kind === 'feathers' ? -8 : -3)
    },
    appear(obj, at, { size, pos } = {}) {
      obj = obj?.root ?? obj
      const s0 = size ?? (obj.userData.baseScale ??= obj.scale.x)
      const a = t - d.when(at); if (pos) obj.position.set(...pos)
      if (a < 0) { obj.visible = false; return }
      obj.visible = true; d.auto('ting', d.when(at), `appear:${obj.uuid}`)
      const k = Math.min(1, a / 0.35), s = a < 0.35 ? (k < 0.7 ? (k / 0.7) * 1.12 : 1.12 - ((k - 0.7) / 0.3) * 0.12) : 1
      obj.scale.setScalar(Math.max(0.001, s0 * s))
      const p = obj.position; burstAt(env.scene, 'sparkle', a, [p.x, p.y + 1.2 * s0, p.z], { size: 1.3 * s0, spread: 1.4 * s0, n: 16 })
      if (!obj.userData.ownMats) { obj.traverse((o) => { if (o.isMesh && o.material) o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone() }); obj.userData.ownMats = true }
      const glow = Math.max(0, 1 - a / 0.5); obj.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) m?.emissive?.setRGB(glow, glow, glow) })
    },
    vanish(obj, at, { size } = {}) {
      obj = obj?.root ?? obj
      const s0 = size ?? (obj.userData.baseScale ??= obj.scale.x)
      const a = t - d.when(at), p = obj.position
      if (a < 0) { obj.visible = true; obj.scale.setScalar(s0); return }
      d.auto('pop', d.when(at), `vanish:${obj.uuid}`)
      obj.visible = a < 0.3; obj.scale.setScalar(Math.max(0.001, s0 * (1 - a / 0.3)))
      burstAt(env.scene, 'puff', a, [p.x, p.y + 1 * s0, p.z], { size: 1.6 * s0, spread: 1.2 * s0 })
      burstAt(env.scene, 'sparkle', a, [p.x, p.y + 1.2 * s0, p.z], { n: 6, size: s0 })
    },
    shake(at, strength = 0.4, dur = 0.35) { state.shakes.push([d.when(at), strength, dur]) },
    knock(obj, at, { dir = [1, 0], mode = 'tip', dist = 6, height = 3 } = {}) {
      const a = t - d.when(at), L = Math.hypot(dir[0], dir[1]) || 1, ux = dir[0] / L, uz = dir[1] / L
      obj.userData.base ??= obj.position.clone(); const b = obj.userData.base; obj.position.copy(b); obj.rotation.set(0, obj.rotation.y, 0)
      if (a <= 0) return
      d.auto(mode === 'tip' ? 'drop' : 'break', d.when(at), `knock:${obj.uuid}`, mode === 'tip' ? 0 : -2)
      burstAt(env.scene, 'puff', a, [b.x, b.y + 0.8, b.z], { size: 1.2, n: 7 })
      if (mode === 'fly') burstAt(env.scene, 'debris', a, [b.x, b.y + 1, b.z], { floor: b.y, n: 6, size: 0.8 })
      if (mode === 'tip') {
        const k = Math.min(1, a / 0.38), ang = (Math.PI / 2) * (k * k) - (a > 0.38 && a < 0.6 ? Math.sin(((a - 0.38) / 0.22) * Math.PI) * 0.12 : 0)
        obj.rotation.x = uz * ang; obj.rotation.z = -ux * ang; obj.position.x = b.x + ux * Math.sin(ang) * 0.6; obj.position.z = b.z + uz * Math.sin(ang) * 0.6
      } else {
        const m = ballistic(a, { x: b.x, y0: b.y, z: b.z, vx: ux * dist, vz: uz * dist, vy: Math.sqrt(2 * 60 * height), g: 60, landY: b.y })
        obj.position.set(m.x, m.y, m.z); const sp = m.landed ? Math.min(1, m.after * 3) : 1
        obj.rotation.x = uz * (m.landed ? Math.PI / 2 : a * 9); obj.rotation.z = -ux * (m.landed ? Math.PI / 2 : a * 9) * sp
      }
    },
    drive(car, route, at, { speed = 10, accel = 8, y = -0.2 } = {}) {
      const a = Math.max(0, t - d.when(at)), total = route.slice(1).reduce((s_, p, i) => s_ + Math.hypot(p[0] - route[i][0], p[1] - route[i][1]), 0)
      const ta = speed / accel, da = (speed * ta) / 2, cruise = Math.max(0, total - 2 * da), tc = cruise / speed, T_ = 2 * ta + tc
      const dist = a < ta ? (accel * a * a) / 2 : a < ta + tc ? da + speed * (a - ta) : a < T_ ? total - (accel * (T_ - a) ** 2) / 2 : total
      const p = along(route, dist), q = along(route, Math.min(total, dist + 2.5)), yaw = Math.atan2(q.x - p.x, q.z - p.z) || p.yaw
      car.position.set(p.x, y, p.z); car.rotation.y = yaw
      if (a > ta + tc && a < T_ + 0.2 && speed > 8) burstAt(env.scene, 'puff', a - (ta + tc), [p.x, y + 0.4, p.z - Math.cos(yaw) * 1.5], { size: 0.8, n: 5, life: 0.9, seed: 21 })
      for (const w of ['wheel-fl', 'wheel-fr', 'wheel-rl', 'wheel-rr']) car.userData.part?.(w, (dist / 1.1) * (180 / Math.PI))
      return { stopped: a >= T_ }
    },
    at(word, nth = 1) { const hits = words.filter((x) => bare(x.word) === bare(word)); return hits[nth - 1] ? hits[nth - 1].start : 1e9 },
    cut(...ws) {
      let n = 0, t0 = 0
      for (const w of ws) { const a = (Array.isArray(w) ? d.at(...w) : d.at(w)) - 0.06; if (raw >= a) { n++; t0 = a } }
      d.u = raw - t0; d.n = n; d.t0 = t0; return n
    },
    hop(c, amt = 0.35, speed = 9) { c.root.position.y += Math.abs(Math.sin(t * speed)) * amt; c.airborne = true },
    gest(c) { c.pose({ armR: [52 + Math.sin(t * 7) * 20, 12], elbowR: 28, armL: [18 + Math.sin(t * 5 + 1) * 12, 8], elbowL: 22, head: [Math.sin(t * 8) * 3, Math.sin(t * 2.3) * 6, 0] }) },
    pop(c) { log.push({ kind: 'pop', key: `pop:${index}:${d.n}:${c.name}`, at: lineStart + d.t0, name: c.name }); const q = cl(d.u / 0.2), b = c.root.scale.x; c.root.scale.y = b * (1 + 0.14 * Math.sin(q * Math.PI) * (1 - q)) },
    talk(c) {
      c.talking = true
      if (!speaking) { c.speak(null); return }
      const m = mouthAt(state.mouth, t)
      const pulse = 0.24 + 0.36 * Math.abs(Math.sin(t * 13.5 + (c.seed ?? 0)))
      const open = m && m.open >= 0.14 ? m.open : pulse
      c.speak({ open, wide: m?.wide ?? 0.35, round: m?.round ?? 0.15 })
    },
    laugh(c, amt = 1) { c.pose({ armL: [20 * amt, 26 * amt], armR: [20 * amt, 26 * amt], head: [-10 + Math.sin(t * 18) * 5 * amt, 0, 0], torso: [-6 * amt, 0, 0] }) },
    big(text) {
      const bl = (state.bigLines ??= {}); bl[index] = true
      if (!/\d/.test(String(text))) state.framing.push(`BIG: "${text}" is not a number`)
      if (bl[index - 1]) state.framing.push(`BIG: line ${index} and ${index + 1} both show a big number`)
      state.big = String(text); log.push({ kind: 'big', key: `big:${index}:${text}`, at: t, text: String(text) })
    },
    allowEmpty() { state.allowEmpty = true },
    sfx(name, at, { gain = 0, pitch = 0 } = {}) { const s = typeof at === 'string' ? d.at(at) : at ?? d.t0; if (s < 1e8) log.push({ kind: 'sfx', key: `sfx:${index}:${name}:${at}`, at: lineStart + s, name, gain, pitch }) },

    // Overlay helpers (Phase H)
    nameTag(c, text, opts = {}) { state.nameTags.push({ c, text: String(text), ...opts }) },
    hudCounter(label, cur, max, opts = {}) { state.hudCounters.push({ label, cur, max, ...opts }) },
    comicCallout(text, opts = {}) { const u = opts.at !== undefined ? t - d.when(opts.at) : d.u; state.comicCallouts.push({ text, u, ...opts }) },
    pollCard(opts) { state.pollCard = opts; state.allowEmpty = true },

    done(floorY = 0) {
      {
        const cp = camera.position, pc = state.prevCam, dt = pc ? t - pc[3] : 1
        if (pc && dt > 0 && dt < 0.1 && Math.hypot(cp.x - pc[0], cp.y - pc[1], cp.z - pc[2]) > 1.5 && !state.insert)
          log.push({ kind: 'shot', key: `jump:${t.toFixed(2)}`, at: t, cam: [cp.x, cp.y, cp.z] })
        state.prevCam = [cp.x, cp.y, cp.z, t]
        state.cutNow = !pc || (dt > 0 && dt < 0.1 && Math.hypot(cp.x - pc[0], cp.y - pc[1], cp.z - pc[2]) > 1.5)
      }
      for (const { c, m, tt, drop } of state.alive ?? []) {
        const J = c.joints; if (!J) continue
        if (m.air && !m.landed) {
          const f = Math.min(1, tt / 0.25)
          J.sh.L.rotation.x += Math.sin(t * 19) * 0.7 * f; J.sh.R.rotation.x -= Math.sin(t * 19 + 0.8) * 0.7 * f
          J.hip.L.rotation.x += Math.sin(t * 15) * 0.6 * f; J.hip.R.rotation.x -= Math.sin(t * 15) * 0.6 * f
          if (drop > 4) { c.root.rotation.z += Math.sin(tt * 4.5) * 0.35 * f; c.root.rotation.x += Math.sin(tt * 3.1 + 1) * 0.25 * f }
        } else if (m.landed && m.after < 0.6) {
          const k = 1 - m.after / 0.6
          J.sh.L.rotation.z += 0.9 * k; J.sh.R.rotation.z -= 0.9 * k; J.hip.L.rotation.x -= 0.35 * k; J.hip.R.rotation.x -= 0.35 * k
        }
      }
      // Staged actors (stage.js) are posed completely by their tracks: no automatic acting, no frame-to-frame inertia
      // (which made a frame depend on the frame before it) and no nudging.
      const loose = cast.filter((c) => !c.staged)
      act(env, loose, state, d.u, d.n)
      smooth(loose, state, t, window.FPS, state.cutNow)
      unclip(loose)

      {
        camera.updateMatrixWorld(true); const vis = cast.filter((c) => c.root.visible), v = new T.Vector3()
        for (const c of vis) if (c.talking && !state.insert && !state.allowEmpty) {
          const h = c.parts.head.getWorldPosition(v).project(camera)
          const top = c.parts.head.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 0.75 * c.root.scale.x, 0)).project(camera)
          if (h.z > 1 || Math.abs(h.x) > 0.95 || h.y < -0.85 || h.y > 0.95)
            state.framing.push(`FRAME: ${c.name} is talking but out of shot (call d.allowEmpty() for off-screen voiceover)`)
          else if (top.y > 1.05 && h.y > 0.6)
            state.framing.push(`FRAME: ${c.name}'s head is cut off at top`)
        }
        // Catch any visible character body/head standing too close to lens or blocking line-of-sight to look target
        if (!state.insert && !state.allowEmpty && vis.length) {
          const cp = camera.position, lp = new T.Vector3(...(state.look ?? [0, 0, 0]))
          const seg = lp.clone().sub(cp), segLenSq = Math.max(0.01, seg.lengthSq())
          for (const c of vis) {
            const sc = c.root.scale.x
            const pts = [c.parts.head?.getWorldPosition(new T.Vector3()), c.parts.torso?.getWorldPosition(new T.Vector3())].filter(Boolean)
            for (const pt of pts) {
              const distCam = pt.distanceTo(cp)
              if (distCam < 2.2 * sc) { state.framing.push(`FRAME: camera inside/too close to ${c.name}`); break }
              const proj = pt.clone().sub(cp).dot(seg) / segLenSq
              if (proj > 0.05 && proj < 0.85) {
                const closest = cp.clone().addScaledVector(seg, proj)
                if (closest.distanceTo(pt) < 1.15 * sc && distCam < 6.0 * sc) {
                  state.framing.push(`FRAME: ${c.name} blocks camera view`); break
                }
              }
            }
          }
        }
        if (!state.insert && !state.allowEmpty && !vis.some((c) => { const q = c.parts.torso.getWorldPosition(new T.Vector3()).project(camera); return q.z < 1 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1 }))
          state.framing.push('FRAME: nobody is in this shot (use d.shot or d.focusProp())')
      }

      {
        const on = cast.filter((c) => c.root.visible && !c.staged && !c.airborne && !c.touching && !c.riding && !c.standOn && !c.contactWith?.size)
        for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) {
          const A = on[i].root.position, B = on[j].root.position, need = 2.3 * (on[i].root.scale.x + on[j].root.scale.x) / 2
          const dx = B.x - A.x, dz = B.z - A.z, dd = Math.hypot(dx, dz)
          if (dd < need && Math.abs(A.y - B.y) < 2) { const push = (need - dd) / 2, ux = dd ? dx / dd : 1, uz = dd ? dz / dd : 0; A.x -= ux * push; A.z -= uz * push; B.x += ux * push; B.z += uz * push }
        }
      }

      for (const [s0, st, du] of state.shakes) {
        const a = t - s0; if (a >= 0 && a < du) {
          const k = st * (1 - a / du)
          camera.position.x += Math.sin(a * 83) * k; camera.position.y += Math.sin(a * 97 + 1) * k * 0.7; camera.position.z += Math.sin(a * 71 + 2) * k * 0.5
        }
      }

      if (env.scene) for (const c of cast) {
        if (!c.root.visible || c.staged || c.airborne || c.touching || c.riding || c.deformed) continue
        const p = c.root.position, [nx, nz] = clearSpot(env.scene, p.x, p.y, p.z, c.root.scale.x, c.root.rotation.y)
        if (Math.abs(nx - p.x) + Math.abs(nz - p.z) > 0.01) p.set(nx, p.y, nz)
      }

      log.push({ kind: 'shot', key: `shot:${index}:${d.n}`, at: lineStart + d.t0, cam: [camera.position.x, camera.position.y, camera.position.z] })
      state.issues = state.framing.concat(report(cast.filter((c) => c.root.visible && !c.airborne && !c.standOn), floorY)).concat(vehicleClips(env.scene, cast, camera), propClips(env.scene, cast), onTheSpot(cast, t, `${index}:${d.n}`))
      window.FK_ISSUES = state.issues
    },
  }
  return d
}

function drawInsert(ctx, W, H, I) {
  const k = Math.min(1, (I.u ?? 1) / 0.2), sc = 0.92 + 0.08 * k
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(sc, sc); ctx.translate(-W / 2, -H / 2)
  if (I.kind === 'clock') {
    ctx.fillStyle = '#050505'; ctx.fillRect(-W, -H, 3 * W, 3 * H); ctx.font = `700 ${Math.round(W * 0.3)}px "Courier New", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.shadowColor = 'rgba(255,40,30,0.85)'; ctx.shadowBlur = W * 0.04; ctx.fillStyle = I.color ?? '#ff2a1f'; ctx.fillText(I.text, W / 2, H * 0.45)
  } else if (I.kind === 'phone') {
    ctx.fillStyle = '#e9edf2'; ctx.fillRect(-W, -H, 3 * W, 3 * H); const w = W * 0.78, h = W * 0.2, x = (W - w) / 2, y = H * 0.4
    ctx.fillStyle = 'rgba(30,40,48,0.92)'; ctx.beginPath(); ctx.roundRect(x, y, w, h, h * 0.25); ctx.fill(); ctx.font = `600 ${Math.round(h * 0.55)}px Montserrat`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = I.color ?? '#7ff0c8'; ctx.fillText(I.text, W / 2, y + h / 2)
  } else if (I.kind === 'note') {
    ctx.fillStyle = '#3a2614'; ctx.fillRect(-W, -H, 3 * W, 3 * H); const w = W * 0.8, h = H * 0.5, x = (W - w) / 2, y = H * 0.18
    ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 30; ctx.fillStyle = '#f2e6c8'; ctx.fillRect(x, y, w, h); ctx.shadowBlur = 0; ctx.fillStyle = '#2a2016'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'
    const lines = String(I.text).split('\n'), fs = Math.min(w / 14, h / (lines.length * 1.45)); ctx.font = `${Math.round(fs)}px Georgia, serif`; lines.forEach((l, i) => ctx.fillText(l, W / 2, y + h * 0.08 + i * fs * 1.4))
  } else if (I.kind === 'sign') {
    ctx.fillStyle = '#e8eef4'; ctx.fillRect(-W, -H, 3 * W, 3 * H); const w = W * 0.84, h = H * 0.36, x = (W - w) / 2, y = H * 0.24
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#c9ced6'; ctx.lineWidth = 6; ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h); ctx.fillStyle = I.color ?? '#d8322c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    const lines = String(I.text).split('\n'), fs = Math.min(w / 9, h / (lines.length * 1.2)); ctx.font = `900 ${Math.round(fs)}px Montserrat`; lines.forEach((l, i) => ctx.fillText(l, W / 2, y + h / 2 + (i - (lines.length - 1) / 2) * fs * 1.15))
  }
  ctx.restore()
}

export function captions(env) {
  const { ctx, W, H, state } = env
  drawWhip(env)
  if (state.insert) drawInsert(ctx, W, H, state.insert)
  drawNameTags(env)
  drawHudCounters(env)
  drawComicCallouts(env)
  drawPollCard(env)
  drawReferenceCaptions(env)
  if (state.big) {
    ctx.save(); ctx.font = '800 300px Montserrat, "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
    ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 48; ctx.strokeStyle = '#0a0706'; ctx.lineWidth = 32; ctx.strokeText(state.big, W / 2, H * 0.2)
    ctx.shadowBlur = 0; ctx.fillStyle = '#ffffff'; ctx.fillText(state.big, W / 2, H * 0.2); ctx.restore()
  }
  banner(ctx, W, state.issues)
}
