// Grounded Roblox acting engine (Phase E):
// Default acting is calm and natural (subtle breathing, head lookAt toward speaker, slight speech nod)
// instead of throwing arms up on every shot. Expressive poses and multi-joint gestures are opt-in via d.emote(c, kind).
import { collisions } from './check.js'

const D = (d) => (d * Math.PI) / 180
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const sm = (x) => { x = cl(x); return x * x * (3 - 2 * x) }
const back = (x) => { x = cl(x); const k = 1.5; return 1 + (k + 1) * (x - 1) ** 3 + k * (x - 1) ** 2 }
const bare = (w) => String(w).toLowerCase().replace(/[^a-z]/g, '')

function apply(c, pose, w = 1) {
  const P = c.posed ?? {}, J = c.joints, set = {}
  for (const k of Object.keys(pose)) if (!P[k]) set[k] = pose[k]
  for (const k of ['armL', 'armR']) if (set[k]) (c.autoArms ??= new Set()).add(k)
  if (set.torso) c.autoTorso = true
  if (w >= 1) { c.pose(set); return }
  const cur = { armL: J.sh.L, armR: J.sh.R, legL: J.hip.L, legR: J.hip.R }
  for (const [k, a] of Object.entries(set)) {
    const g = cur[k]; if (!g) continue; const mir = k === 'armR' || k === 'legR' ? -1 : 1
    g.rotation.x = g.rotation.x * (1 - w) + -D(a[0] ?? 0) * w
    g.rotation.z = g.rotation.z * (1 - w) + mir * D(a[1] ?? 0) * w
  }
  if (set.head) {
    const n = J.neck.rotation
    n.set(n.x * (1 - w) + D(set.head[0] ?? 0) * w, n.y * (1 - w) + D(set.head[1] ?? 0) * w, n.z * (1 - w) + D(set.head[2] ?? 0) * w)
  }
  if (set.torso) {
    const b = J.body.rotation
    b.set(b.x * (1 - w) + D(set.torso[0] ?? 0) * w, b.y * (1 - w) + D(set.torso[1] ?? 0) * w, b.z * (1 - w) + D(set.torso[2] ?? 0) * w)
  }
  c.pose({})
}

const EMOTES = {
  shock: { armL: [78, 52], armR: [66, 48], elbowL: 34, elbowR: 28, head: [-10, 0, -6], torso: [-8, 4, -4] },
  happy: { armL: [142, 26], armR: [142, 26], elbowL: 16, elbowR: 16, head: [-8, 0, 0], torso: [-4, 0, 0] },
  angry: { armR: [92, 8], elbowR: 14, armL: [-8, 6], torso: [10, -10, 0], head: [6, 4, 0] },
  sad: { armL: [18, 4], armR: [18, 4], elbowL: 35, elbowR: 35, head: [14, 0, 0], torso: [6, 0, 0] },
  worried: { armL: [142, 22], armR: [132, 20], elbowL: 52, elbowR: 48, head: [4, -4, 4], torso: [4, 0, 0] },
  smug: { armR: [-8, 34], elbowR: 42, armL: [8, 6], head: [-4, 0, 8], torso: [0, 8, 0] },
  explain: { armR: [58, 14], elbowR: 38, armL: [24, 10], elbowL: 28, head: [0, 0, 4] },
  cry_wipe: { armL: [78, -28], elbowL: [88, -32], armR: [6, 4], elbowR: 10, head: [10, 8, -6], self: true },
  hold_sign: { armL: [52, 8], elbowL: 58, armR: [52, 8], elbowR: 58, self: true },
  cover_mouth: { armL: [86, -18], elbowL: 85, armR: [86, -18], elbowR: 85, head: [-8, 0, 0], self: true },
  crossed_arms: { armL: [34, -18], elbowL: [78, -42], armR: [34, -18], elbowR: [78, -42], self: true },
  sit_desk: { legL: [88, 3], legR: [88, 3], kneeL: -88, kneeR: -88, armL: [46, 4], elbowL: 36, armR: [46, 4], elbowR: 36 },
}

function lookAt(c, vis, speaker) {
  const o = speaker && speaker !== c ? speaker : vis.find((x) => x !== c && x.root.position.distanceTo(c.root.position) < 14)
  if (!o) return 0
  const yaw = c.root.rotation.y, dx = o.root.position.x - c.root.position.x, dz = o.root.position.z - c.root.position.z
  const lx = dx * Math.cos(yaw) - dz * Math.sin(yaw), lz = dx * Math.sin(yaw) + dz * Math.cos(yaw)
  return cl((Math.atan2(lx, lz) * 180) / Math.PI, -45, 45)
}

export function act(env, cast, state, shotU = env.raw) {
  const { globalT: t, raw, words = [] } = env, camera = env.camera
  const vis = cast.filter((c) => c.root.visible && c.joints?.neck), speaker = vis.find((c) => c.talking)
  const busy = (c) => c.airborne || c.walking || c.touching || c.riding || c.sitting || c.emoting || c.still

  let beat = 0
  for (const w of words) {
    const x = raw - w.start; if (x < 0 || x > 1.2) continue
    const amp = cl(bare(w.word).length / 5, 0.35, 1)
    beat = Math.max(beat, amp * (x < 0.09 ? sm(x / 0.09) : Math.exp(-(x - 0.09) / 0.3)))
  }

  let who = speaker
  if (!speaker && words.length && vis.length && camera) {
    let best = 1e9
    for (const c of vis) {
      const q = c.parts.torso.getWorldPosition(c.root.position.clone()).project(camera)
      const sc = Math.abs(q.x) + Math.abs(q.y) * 0.5 + (q.z > 1 ? 9 : 0)
      if (sc < best && sc < 1.6) { best = sc; who = c }
    }
  }
  const lead = who

  for (const c of vis) { c.autoArms = new Set(); c.autoTorso = false; c.added = [] }
  for (const c of vis) {
    if (busy(c)) continue
    const s = c.seed ?? 1, P = c.posed ?? {}, J = c.joints
    const add = (g, ax, v) => { g.rotation[ax] += v; c.added.push([g, ax, v]) }
    const br = Math.sin(t * 1.9 + s), br2 = Math.sin(t * 1.3 + s * 2)

    if (P.armL) add(J.sh.L, 'x', -D(1.5 * br)); if (P.armR) add(J.sh.R, 'x', -D(1.5 * br2))
    if (P.head) { add(J.neck, 'y', D(1.6 * br2)); add(J.neck, 'x', D(1.0 * br)) }
    if (P.torso) add(J.body, 'x', D(0.8 * br))

    const emKey = c.emote
    if (emKey && EMOTES[emKey]) {
      const pose = EMOTES[emKey], k = back(Math.max(0, shotU) / 0.2)
      if (pose.self) c.allowSelf = true
      const sc = (a) => a && [a[0] * k, (a[1] ?? 0) * k]
      const look = lead && c !== lead ? lookAt(c, vis, lead) * 0.6 : 0
      apply(c, {
        armL: sc(pose.armL), armR: sc(pose.armR),
        elbowL: pose.elbowL !== undefined ? (Array.isArray(pose.elbowL) ? [pose.elbowL[0] * k, pose.elbowL[1] * k] : pose.elbowL * k) : undefined,
        elbowR: pose.elbowR !== undefined ? (Array.isArray(pose.elbowR) ? [pose.elbowR[0] * k, pose.elbowR[1] * k] : pose.elbowR * k) : undefined,
        legL: sc(pose.legL), legR: sc(pose.legR),
        kneeL: pose.kneeL !== undefined ? pose.kneeL * k : undefined,
        kneeR: pose.kneeR !== undefined ? pose.kneeR * k : undefined,
        head: [(pose.head?.[0] ?? 0) * k + (c === speaker ? 2.5 * beat : 0), look + (pose.head?.[1] ?? 0) * k, (pose.head?.[2] ?? 0) * k],
        torso: [(pose.torso?.[0] ?? 0) * k, (pose.torso?.[1] ?? 0) * k, (pose.torso?.[2] ?? 0) * k],
      })
    } else {
      // Dynamic conversational & reactive presence: speaker emphasizes with smooth curved forearms & head;
      // listeners gaze toward speaker, nod attentively, and subtly shift weight so nobody looks frozen.
      const isSpk = c === speaker
      const yaw = lead && !isSpk ? lookAt(c, vis, lead) : 0
      const sway = (a) => a * Math.sin(t * 1.65 + s)
      const sway2 = (a) => a * Math.sin(t * 2.3 + s * 1.7)
      const gA = isSpk ? (12 + 24 * beat) : 0
      const gB = isSpk ? (8 + 16 * Math.abs(Math.cos(t * 3.1 + s)) * beat) : 0
      const nod = isSpk ? 3.8 * beat : 2.0 * Math.sin(t * 1.2 + s * 2) * (words.length ? 1 : 0.4)
      apply(c, {
        armL: [sway(2.4) + (isSpk ? gB : 2), 4 + (isSpk ? 4 * beat : 0)],
        armR: [-sway(2.4) + (isSpk ? gA : 2), 4 + (isSpk ? 5 * beat : 0)],
        elbowL: isSpk ? 18 + 26 * beat : 10 + sway(3),
        elbowR: isSpk ? 24 + 34 * beat : 10 - sway(3),
        head: [sway(1.4) + nod, yaw + (isSpk ? sway2(5.5) : sway(3.0)), sway(1.6)],
        torso: [sway(0.8) + (isSpk ? 2.2 * beat : 0), cl(yaw * 0.25 + (isSpk ? sway(2.5) : 0), -12, 12), sway(0.6)],
      })
    }
  }
}

export function smooth(cast, state, t, fps, cut) {
  const mem = (state.inertia ??= {}), dt = 1 / (fps || 30), decay = Math.exp(-dt / 0.05)
  for (const c of cast) {
    const J = c.joints; if (!J?.neck || !c.root.visible) { delete mem[c.name]; continue }
    const gs = [J.sh.L, J.sh.R, J.neck, J.body, ...(J.elbow ? [J.elbow.L, J.elbow.R] : []), ...(J.hip && !c.walking ? [J.hip.L, J.hip.R, J.knee.L, J.knee.R] : [])]   // legs too (not mid-walk), so sitting and standing ease instead of snapping
    const tgt = []
    for (const g of gs) tgt.push(g.rotation.x, g.rotation.y, g.rotation.z)
    const m = mem[c.name]
    const fresh = !m || m.tgt.length !== tgt.length || cut || Math.abs(t - m.t - dt) > dt * 0.5 || c.airborne || c.root.position.distanceTo(m.pos) > 1.5
    if (fresh) { mem[c.name] = { t, tgt, d: tgt.map(() => 0), off: tgt.map(() => 0), out: tgt.slice(), pos: c.root.position.clone() }; continue }
    const off = m.off, out = []
    for (let i = 0; i < tgt.length; i++) {
      const dl = tgt[i] - m.tgt[i]
      if (Math.abs(dl) > 0.3 && Math.abs(dl) > 2.5 * Math.abs(m.d[i]) + 0.1) off[i] = m.out[i] - tgt[i]
      else off[i] *= decay
      if (Math.abs(off[i]) < 1e-3) off[i] = 0
      out.push(tgt[i] + off[i]); m.d[i] = dl
    }
    gs.forEach((g, j) => g.rotation.set(out[j * 3], out[j * 3 + 1], out[j * 3 + 2]))
    c.pose({})
    Object.assign(m, { t, tgt, out, pos: c.root.position.clone() })
  }
}

export function unclip(cast) {
  const vis = cast.filter((c) => c.root.visible && c.joints?.neck && !c.allowSelf && !c.deformed)
  for (let pass = 0; pass < 2; pass++) {
    const iss = collisions(vis, -1e9); if (!iss.length) return
    for (const x of iss) {
      const m = /^(\S+): (\S+) in (\S+)$/.exec(x); if (!m) continue
      for (const name of [m[1], m[3]]) {
        const c = vis.find((v) => v.name === name)
        if (!c?.autoArms?.size && !c?.autoTorso && !c?.added?.length) continue
        for (const [g, ax, v] of c.added ?? []) g.rotation[ax] -= v; c.added = []
        if (c.autoTorso) { c.joints.body.rotation.set(0, 0, 0); c.autoTorso = false }
        for (const k of c.autoArms ?? []) { const g = k === 'armL' ? c.joints.sh.L : c.joints.sh.R; g.rotation.set(-D(4), 0, (k === 'armL' ? 1 : -1) * D(6)) }
        c.autoArms?.clear(); c.pose({})
      }
    }
  }
}
