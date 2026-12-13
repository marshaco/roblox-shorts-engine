// The validator: what the frames really hold, checked across time. It reads the evaluated scene graph (people's roots and
// hands, props' world transforms, vehicles' bounds, the camera) after each frame's update, never the names of the actions
// that put them there. An "enter" that starts in plain view is still a pop-in; a "give" whose prop leaves both hands is
// still a floating prop.
//
// Three stages:
//   static   once per scene: terrain through buildings, vehicle scale, cars across a kerb
//   temporal every frame of the check pass: pop-in/out, jumps, rotation snaps, scale changes, floating and detached
//            props, hand-to-hand snaps, people continuity across cuts
//   exposure in stills: how bright the faces on screen are
//
// The engine calls FK_SAMPLE(frame) after every update while FK_SAMPLE_ON is set; render.mjs then asks FK_TEMPORAL()
// for the findings. Cheap tests first (projection, distances); raycasts only for the few candidates that need them.
import { T } from './core.js'
import { RIG, VEHICLE_ROOF, vehicleClass } from './catalog.js'
import { terrainClashes } from './terrain.js'

const SPEED = { person: 9, vehicle: 45, prop: 30 }
let FR = [], META = { scenes: new Map() }

function shown(o) { for (let p = o; p; p = p.parent) if (p.visible === false) return false; return true }
function inside(o, key) { for (let p = o; p; p = p.parent) if (p.userData[key]) return p; return null }

/** Everything worth tracking in a scene (cached per scene; the scene's things are built once in create()). */
function entities(scene) {
  let E = META.scenes.get(scene.uuid)
  if (E) return E
  E = { people: [], props: [], vehicles: [], solids: null, ground: null }
  scene.traverse((o) => {
    if (o.userData.rig) E.people.push(o)
    else if ((o.userData.prop || o.userData.carried) && !inside(o.parent ?? o, 'carried') && !inside(o, 'rig') && !inside(o, 'vehicle') && !o.isLight) { if (!inside(o.parent ?? scene, 'prop')) E.props.push(o) }   // things glued to a car move with the car
    else if (o.userData.vehicle && !inside(o.parent ?? scene, 'vehicle')) E.vehicles.push(o)
  })
  E.props = E.props.filter((o) => !o.userData.tex || o.children.length || o.isMesh)   // beams and light pools are carried too: keep real objects
  E.props = E.props.filter((o) => { const b = new T.Box3().setFromObject(o); const sz = b.getSize(new T.Vector3()); return isFinite(sz.x) && Math.max(sz.x, sz.y, sz.z) < 6 && !(o.material?.transparent) })
  let n = 0; for (const o of [...E.people, ...E.props, ...E.vehicles]) o.userData._vid ??= String(n++)
  META.scenes.set(scene.uuid, E)
  return E
}
const sid = (o, k) => k + (o.userData._vid ?? o.uuid.slice(0, 6))
function solidsOf(scene, E) {
  if (E.solids) return E.solids
  E.solids = []; E.supports = []
  scene.traverse((o) => {
    if (!o.isMesh || inside(o, 'rig') || inside(o, 'skyDome') || (o.material?.transparent && o.material?.depthWrite === false) || o.userData.hill) return
    E.supports.push(o)   // anything can hold a prop up, other props included (a sandwich on a plate)
    if (!inside(o, 'carried') && !inside(o, 'prop')) E.solids.push(o)
  })
  return E.solids
}
let _ray = null
const R = () => (_ray ??= new T.Raycaster())
/** Is a point hidden behind scenery (walls, cars, trees) from the camera? */
function occluded(scene, E, cam, p) {
  const dir = p.clone().sub(cam.position), L = dir.length(); R().set(cam.position, dir.normalize()); R().near = 0.05; R().far = L - 0.4
  const meshes = solidsOf(scene, E).filter((m) => shown(m))
  return R().intersectObjects(meshes, false).length > 0
}
const gapCache = new Map()
function supportGap(scene, E, box, self) {
  const key = `${scene.uuid}:${box.min.toArray().concat(box.max.toArray()).map((v) => v.toFixed(2)).join(',')}`
  if (gapCache.has(key)) return gapCache.get(key)
  solidsOf(scene, E)
  const c = box.getCenter(new T.Vector3()), from = new T.Vector3(c.x, box.min.y + 0.35, c.z)   // from a little inside it: a prop sunk into its surface still finds it
  R().set(from, new T.Vector3(0, -1, 0)); R().near = 0; R().far = 40
  const own = new Set(); self?.traverse((m) => own.add(m))
  const hit = R().intersectObjects(E.supports.filter((m) => !own.has(m) && shown(m)), false)[0]
  const g = hit ? box.min.y - hit.point.y : box.min.y
  gapCache.set(key, g); return g
}

function project(cam, p) { const q = p.clone().project(cam); return { x: q.x, y: q.y, in: q.z < 1 && q.z > -1 && Math.abs(q.x) < 0.98 && Math.abs(q.y) < 0.98 } }

/** Record one frame (called by the engine after the scene's update). */
export function sample({ t, beat, scene, camera }) {
  const E = entities(scene), cam = camera
  cam.updateMatrixWorld(true); scene.updateMatrixWorld(true)
  const f = { t, beat, cam: [cam.position.x, cam.position.y, cam.position.z], camQ: cam.quaternion.toArray(), fov: cam.fov, scene: scene.uuid, insert: !!(window.FK_LAST?.state?.insert || window.FK_LAST?.state?.big), ents: {} }
  const v = new T.Vector3()
  for (const r of E.people) {
    const C = r.userData.rig, vis = shown(r)
    const rec = { k: 'person', vis, p: [r.position.x, r.position.y, r.position.z], yaw: r.rotation.y, s: r.scale.x, sy: r.scale.y }
    if (vis) {
      const head = C.parts.head.getWorldPosition(new T.Vector3()), torso = C.parts.torso.getWorldPosition(new T.Vector3())
      const ph = project(cam, head), pt = project(cam, torso)
      rec.on = ph.in || pt.in; rec.head = head.toArray(); rec.torso = torso.toArray(); rec.camD = head.distanceTo(cam.position)
      rec.air = !!(C.airborne || C.sitting || C.riding || C.touching)
      rec.grips = {}; for (const h of ['L', 'R']) { const g = C.sockets?.['hand' + h]; if (g) rec.grips[h] = g.getWorldPosition(v).toArray() }
    }
    f.ents[r.name || sid(r, 'person')] = rec
  }
  for (const o of E.props) {
    const vis = shown(o), rec = { k: 'prop', vis }
    if (vis) {
      const b = new T.Box3().setFromObject(o), c = b.getCenter(new T.Vector3()), sz = b.getSize(new T.Vector3())
      rec.p = c.toArray(); rec.size = Math.max(sz.x, sz.y, sz.z); rec.minY = b.min.y; rec.on = project(cam, c).in; rec.held = o.userData.heldBy ?? null; rec.hand = o.userData.heldHand ?? null
      rec.box = [b.min.toArray(), b.max.toArray()]; rec.uuid = o.uuid; rec.fly = !!o.userData.flying
    } else rec.p = null
    f.ents['prop:' + (o.name || sid(o, 'p'))] = rec
  }
  for (const o of E.vehicles) {
    const vis = shown(o); const rec = { k: 'vehicle', vis, p: [o.position.x, o.position.y, o.position.z], yaw: o.rotation.y, s: o.scale.x }
    if (vis) rec.on = project(cam, o.getWorldPosition(v).clone().add(new T.Vector3(0, 1.5, 0))).in
    f.ents['car:' + (o.name || o.userData.vehicle + ':' + sid(o, 'v'))] = rec
  }
  FR.push(f)
  window.FK_HASHES = window.FK_HASHES ?? []
  window.FK_HASHES.push([Math.round(t * 1000), hashFrame(f)])
}
function hashFrame(f) {
  let h = 2166136261
  const add = (x) => { const s = typeof x === 'number' ? x.toFixed(4) : String(x); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } }
  for (const k of Object.keys(f.ents).sort()) { const e = f.ents[k]; add(k); add(e.vis ? 1 : 0); if (!e.vis) continue; if (e.p) e.p.forEach(add); if (e.yaw != null) add(e.yaw); if (e.grips) for (const g of Object.values(e.grips)) g.forEach(add); if (e.held) add(e.held) }
  f.cam.forEach(add)
  return (h >>> 0).toString(16)
}

export function reset() { FR = []; window.FK_HASHES = []; META = { scenes: new Map() }; gapCache.clear() }

/** Static checks of a scene: terrain, vehicle scale, cars across a kerb. */
export function staticChecks(scene) {
  const out = [], E = entities(scene)
  for (const c of terrainClashes(scene)) out.push({ sev: 'error', type: 'terrain', entity: 'hill', at: c.at, detail: `a hill reaches ${c.depth} studs into a building`, cause: 'decorative terrain placed without the building footprints', fix: 'resolveTerrain(root) after building the place (world() and stage() do it)' })
  for (const o of E.vehicles) {
    if (!shown(o)) continue
    o.updateMatrixWorld(true)
    const b = new T.Box3().setFromObject(o), h = b.max.y - o.position.y, cls = vehicleClass(o.userData.vehicle), [lo, hi] = VEHICLE_ROOF[cls] ?? [0.6, 1.6], ratio = h / RIG.height
    if (o.userData.vehicle && !o.userData.vehicle.includes?.('model') && (ratio < lo || ratio > hi) && !o.userData.scaleWhy)
      out.push({ sev: 'error', type: 'scale', entity: `car:${o.name || o.userData.vehicle}`, at: [+o.position.x.toFixed(1), +o.position.z.toFixed(1)], detail: `${o.userData.vehicle} is ${h.toFixed(2)} studs tall = ${(ratio * 100).toFixed(0)}% of a person (expected ${lo * 100}-${hi * 100}%)`, cause: 'vehicle drawn at the old model scale', fix: 'use the catalog scale (drop render.legacyVehicles) or declare userData.scaleWhy' })
    // the ground under the four corners of its footprint: a car is level on one surface, not across a kerb
    // world yaw and position: a car can sit inside a rotated group (a special lot's parking)
    const wy = new T.Euler().setFromQuaternion(o.getWorldQuaternion(new T.Quaternion()), 'YXZ').y, wp = o.getWorldPosition(new T.Vector3())
    const q = new T.Quaternion().setFromEuler(new T.Euler(0, wy, 0)), half = null
    const sz = new T.Vector3(); { const r0 = o.rotation.y; o.rotation.y = r0 - wy; o.updateMatrixWorld(true); new T.Box3().setFromObject(o).getSize(sz); o.rotation.y = r0; o.updateMatrixWorld(true) }
    const ys = []; for (const [sx, sz2] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const p = new T.Vector3(sx * sz.x * 0.42, 0, sz2 * sz.z * 0.42).applyQuaternion(q).add(wp)
      R().set(new T.Vector3(p.x, wp.y + 1.2, p.z), new T.Vector3(0, -1, 0)); R().near = 0; R().far = 4
      const hit = R().intersectObjects(solidsOf(scene, E).filter((m) => shown(m) && !inside(m, 'vehicle')), false)[0]; ys.push(hit ? hit.point.y : 0)
    }
    void half
    if (Math.max(...ys) - Math.min(...ys) > 0.12) out.push({ sev: 'error', type: 'parking', entity: `car:${o.name || o.userData.vehicle}`, at: [+o.position.x.toFixed(1), +o.position.z.toFixed(1)], detail: `its wheels stand on ground ${Math.min(...ys).toFixed(2)} to ${Math.max(...ys).toFixed(2)}: it straddles a kerb`, cause: 'placed by coordinates, not against the kerb', fix: "S.vehicle(car, { park: { z, side: 'near' } })" })
  }
  return out
}

/** The temporal rules over the recorded frames. */
export function temporal({ fps = 30, mechanics = [] } = {}) {
  const out = [], dt = 1 / fps
  const cutBetween = (a, b) => {
    if (!a || !b || a.scene !== b.scene || Math.abs(b.t - a.t - dt) > dt * 0.6 || a.insert !== b.insert) return true
    const dp = Math.hypot(b.cam[0] - a.cam[0], b.cam[1] - a.cam[1], b.cam[2] - a.cam[2])
    const qa = new T.Quaternion().fromArray(a.camQ), qb = new T.Quaternion().fromArray(b.camQ)
    // a cut is a new viewpoint. A punch-in (the same camera, a few degrees of lens) is not: it hides nothing.
    return dp > 1.5 || qa.angleTo(qb) > 0.35 || Math.max(a.fov, b.fov) / Math.min(a.fov, b.fov) > 1.6
  }
  const mech = (who, t) => mechanics.some((m) => m.who === who && t >= m.t0 && t <= m.t1)
  const add = (x) => out.push(x)
  for (let i = 1; i < FR.length; i++) {
    const a = FR[i - 1], b = FR[i], cut = cutBetween(a, b)
    for (const id of Object.keys(b.ents)) {
      const e1 = b.ents[id], e0 = a.ents[id]; if (!e0) continue
      const kind = e1.k
      if (b.insert || a.insert) continue
      // ---- appearing and disappearing in plain view
      if (!cut && kind !== 'prop') {
        if (!e0.vis && e1.vis && e1.on && !mech(id, b.t)) add({ sev: 'error', type: 'pop-in', t: b.t, beat: b.beat, entity: id, detail: `not in the world at ${a.t.toFixed(2)}s, in plain view at ${b.t.toFixed(2)}s, same shot`, cause: 'made visible where the camera can see it', fix: 'enter from out of frame or from behind something, or reveal it with a cut; a deliberate spawn must be declared (actor.spawn)', _occl: e1 })
        if (e0.vis && e0.on && !e1.vis && !mech(id, b.t)) add({ sev: 'error', type: 'pop-out', t: b.t, beat: b.beat, entity: id, detail: 'vanished from plain view within a shot', cause: 'hidden while on screen', fix: 'exit out of frame or behind something, or cut away first', _occl: e0, _prev: true })
      }
      if (kind === 'prop' && !cut && e1.vis !== e0.vis && (e1.vis ? e1.on : e0.on) && !e1.held && !e0.held) add({ sev: 'warn', type: e1.vis ? 'prop-pop-in' : 'prop-pop-out', t: b.t, beat: b.beat, entity: id, detail: `a prop ${e1.vis ? 'appeared' : 'disappeared'} in view`, cause: 'visibility toggled within a shot', fix: 'have someone bring it in or take it, or change it at a cut (d.appear is a declared effect)' })
      if (!e0.vis || !e1.vis || !e0.p || !e1.p) continue
      const dp = Math.hypot(e1.p[0] - e0.p[0], e1.p[2] - e0.p[2]), dy = e1.p[1] - e0.p[1]
      // ---- jumps within a shot
      if (!cut && (e1.on || e0.on)) {
        const vmax = SPEED[kind] * (e1.s ?? 1)
        if (dp > vmax * dt + 0.25) add({ sev: 'error', type: 'jump', t: b.t, beat: b.beat, entity: id, detail: `moved ${dp.toFixed(2)} studs in one frame (limit ${(vmax * dt + 0.25).toFixed(2)})`, cause: 'a position reset within a continuous shot (a per-shot formula or a cut that is not a camera cut)', fix: 'carry the position on from the previous action' })
        if (kind === 'person' && !e1.air && !e0.air && Math.abs(dy) > 0.35) add({ sev: 'warn', type: 'vertical-step', t: b.t, beat: b.beat, entity: id, detail: `rose or dropped ${dy.toFixed(2)} in one frame while standing`, cause: 'a ground height change or a pose reset', fix: 'check the floor under them' })
        if (kind === 'person' && e1.yaw != null) { const dyaw = Math.abs(Math.atan2(Math.sin(e1.yaw - e0.yaw), Math.cos(e1.yaw - e0.yaw))); if (dyaw > 0.62) add({ sev: 'warn', type: 'rotation-snap', t: b.t, beat: b.beat, entity: id, detail: `turned ${(dyaw * 57.3).toFixed(0)} deg in one frame`, cause: 'heading set, not turned', fix: 'turnTo / an eased turn' }) }
        if (e1.s != null && e0.s != null && (Math.abs(e1.s - e0.s) > 0.02 * e0.s || Math.abs((e1.sy ?? e1.s) - (e0.sy ?? e0.s)) > 0.05 * e0.s)) add({ sev: 'note', type: 'scale-change', t: b.t, beat: b.beat, entity: id, detail: `scale ${e0.s.toFixed(2)} -> ${e1.s.toFixed(2)}`, cause: 'a squash or pop effect', fix: 'fine if intended' })
      }
      // ---- across a cut: the same person in the same place should still be there (a camera cut is not a time jump)
      if (cut && kind === 'person' && e0.on && e1.on && a.scene === b.scene && a.beat === b.beat && dp > 1.2 && dp < 40) add({ sev: 'warn', type: 'cut-continuity', t: b.t, beat: b.beat, entity: id, detail: `moved ${dp.toFixed(1)} studs across a cut inside one beat`, cause: 'positions set per shot', fix: 'let the world carry on across the cut' })
    }
    // ---- props: held means in a hand; not held means supported
    for (const id of Object.keys(b.ents)) {
      const e = b.ents[id]; if (e.k !== 'prop' || !e.vis || !e.on) continue
      const hands = []; for (const [pid, q] of Object.entries(b.ents)) if (q.k === 'person' && q.vis && q.grips) for (const [h, g] of Object.entries(q.grips)) hands.push({ pid, h, d: Math.hypot(g[0] - e.p[0], g[1] - e.p[1], g[2] - e.p[2]) })
      hands.sort((x, y) => x.d - y.d); const near = hands[0], reach = (e.size ?? 0.5) / 2 + 0.55
      if (e.held && (e.hand === 'head' || e.hand === 'back' || e.hand === 'torso')) continue   // worn on a body socket, not in a hand
      else if (e.held) {
        const own = hands.find((x) => x.pid === e.held && x.h === e.hand) ?? near
        if (!own || own.d > reach) add({ sev: 'error', type: 'detached', t: b.t, beat: b.beat, entity: id, detail: `held by ${e.held} but ${own ? own.d.toFixed(2) : '?'} studs from that hand`, cause: 'attachment transform wrong', fix: 'check the prop grip in catalog.js' })
        const e0 = a.ents[id]
        if (!cut && e0?.vis && e0.held && e0.held !== e.held) {
          const jumpP = e0.p ? Math.hypot(e.p[0] - e0.p[0], e.p[1] - e0.p[1], e.p[2] - e0.p[2]) : 0
          const other = hands.find((x) => x.pid === e0.held)
          if (jumpP > 0.3) add({ sev: 'error', type: 'hand-snap', t: b.t, beat: b.beat, entity: id, detail: `jumped ${jumpP.toFixed(2)} studs changing hands ${e0.held} -> ${e.held}`, cause: 'ownership switched before the hands met', fix: 'give(): both hands at the meeting point at the switch' })
          if (other && other.d > reach + 0.3) add({ sev: 'warn', type: 'handover-gap', t: b.t, beat: b.beat, entity: id, detail: `the giver's hand was ${other.d.toFixed(2)} away at the switch`, cause: 'hands did not meet', fix: 'bring them closer' })
        }
        continue
      }
      if (e.fly) continue   // a declared flight (a dropped crown, a blown packet): airborne on purpose
      if (near && near.d < reach) continue   // in someone's hand without being attached: fine if it stays there
      e.gap ??= null
      out.push({ _support: true, t: b.t, beat: b.beat, entity: id, e, near, scene: b.scene, f: i })
    }
  }
  return out
}

/** Resolve candidates that need raycasts (support gaps, occlusion of pop-ins), merge runs, rank. */
export function finish(raw, scenes) {
  const byScene = new Map(scenes.map((s) => [s.uuid, s]))
  const out = []
  for (const x of raw) {
    if (x._support) {
      const sc = byScene.get(x.scene); if (!sc) continue
      const E = entities(sc), box = new T.Box3(new T.Vector3(...x.e.box[0]), new T.Vector3(...x.e.box[1])), self = E.props.find((o) => o.uuid === x.e.uuid), gap = supportGap(sc, E, box, self)
      if (gap > 0.12) out.push({ sev: 'error', type: 'floating', t: x.t, beat: x.beat, entity: x.entity, detail: `${gap.toFixed(2)} studs above anything under it${x.near ? `, ${x.near.d.toFixed(2)} from ${x.near.pid}'s hand ${x.near.h}` : ''}`, cause: x.near && x.near.d < 2.6 ? 'placed near a hand in world space instead of attached to it' : 'placed without a supporting surface', fix: x.near && x.near.d < 2.6 ? 'stage: actor.hold(prop) / pickUp / give (attached to the hand socket)' : 'stage prop { on: surface } snaps it onto the surface' })
      continue
    }
    if (x._occl && x.type.startsWith('pop')) {
      const f = FR.find((q) => Math.abs(q.t - x.t + (x._prev ? 1 / 30 : 0)) < 1e-6) ?? FR.find((q) => Math.abs(q.t - x.t) < 1e-6), sc = f && byScene.get(f.scene)
      if (sc && x._occl.head) { const cam = { position: new T.Vector3(...f.cam) }, E = entities(sc); if (occluded(sc, E, cam, new T.Vector3(...x._occl.head)) && occluded(sc, E, cam, new T.Vector3(...x._occl.torso))) continue }
    }
    const { _occl, _prev, ...clean } = x; void _occl; void _prev; out.push(clean)
  }
  // merge consecutive frames of the same finding
  out.sort((a, b) => (a.entity + a.type).localeCompare(b.entity + b.type) || (a.t ?? 0) - (b.t ?? 0))
  const merged = []
  for (const x of out) { const last = merged[merged.length - 1]; if (last && last.entity === x.entity && last.type === x.type && x.t != null && x.t - (last.t1 ?? last.t) < 0.1) { last.t1 = x.t; last.frames++ } else merged.push({ ...x, t1: x.t, frames: 1 }) }
  const rank = { error: 0, warn: 1, note: 2 }
  merged.sort((a, b) => rank[a.sev] - rank[b.sev] || (a.t ?? 0) - (b.t ?? 0))
  return merged
}

/** Face brightness in the finished frame (stills): mean luma (0..1) in a box around each on-screen face. */
export function exposure(ctx, W, H, scene, camera) {
  const out = [], E = entities(scene)
  for (const r of E.people) {
    if (!shown(r)) continue
    const C = r.userData.rig, h = C.parts.head.getWorldPosition(new T.Vector3()), d = h.distanceTo(camera.position); if (d > 30) continue
    const q = h.clone().project(camera); if (q.z > 1 || Math.abs(q.x) > 0.9 || Math.abs(q.y) > 0.9) continue
    if (occluded(scene, E, camera, h)) continue
    const px = (q.x * 0.5 + 0.5) * W, py = (-q.y * 0.5 + 0.5) * H, s = Math.max(6, Math.min(120, (H * 0.6) / d))
    const img = ctx.getImageData(Math.round(px - s / 2), Math.round(py - s / 2), Math.round(s), Math.round(s)).data
    let sum = 0, n = 0; for (let i = 0; i < img.length; i += 16) { sum += (0.2126 * img[i] + 0.7152 * img[i + 1] + 0.0722 * img[i + 2]) / 255; n++ }
    out.push({ who: r.name, luma: +(sum / Math.max(1, n)).toFixed(3), dist: +d.toFixed(1) })
  }
  return out
}

export function frames() { return FR }
export function install() {
  window.FK_SAMPLE = sample
  window.FK_VALIDATE_RESET = reset
  window.FK_STATIC = () => { const seen = new Set(); return (window.FK_SCENES ?? []).filter((x, i, a) => a.findIndex((y) => y.scene === x.scene) === i).flatMap((x) => staticChecks(x.scene)).filter((f) => { const k = `${f.type}|${f.entity}|${f.detail}|${f.at}`; if (seen.has(k)) return false; seen.add(k); return true }) }
  window.FK_TEMPORAL = () => {
    const scenes = (window.FK_SCENES ?? []).map((x) => x.scene), mech = scenes.flatMap((s) => s.userData.mechanics ?? [])
    const corrections = scenes.flatMap((s) => [...(s.userData.corrections ?? []), ...((s.userData.stage?.log) ?? [])])
    return { findings: finish(temporal({ fps: window.FPS ?? 30, mechanics: mech }), scenes), frames: FR.length, corrections }
  }
  window.FK_EXPOSURE = () => { const L = window.FK_LAST; if (!L) return []; const out = document.getElementById('out'); return exposure(out.getContext('2d'), out.width, out.height, L.scene, L.camera) }
}
