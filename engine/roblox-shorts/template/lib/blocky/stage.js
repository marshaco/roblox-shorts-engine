// stage(): a persistent world the director choreographs once for the whole episode.
//
// The narration only says WHEN; the stage says what everyone and everything is doing at any moment t, as a pure
// function of t. Actors, props and vehicles keep their places across cuts and beats. Every action starts from where
// the previous one ended, so a person can't jump, pop in or lose what they are holding unless a scene says so
// explicitly (and the validator still checks the result).
//
//   const S = stage(env)                                   // in create(), after the places are built
//   const me = S.actor(c, { at: [0, -4], yaw: 180 })       // in the world from the start, standing there
//   const cop = S.actor(c2, { exist: false })              // not in the world until an entrance
//   const sand = S.prop('sandwich', { on: counter.slot(0) })
//   me.at('b3.walked').walkTo([4, -10]).sit(bench.seat(0))
//   cop.at('b7.police-1.5').enter({ from: [-1, -90], to: [-1, -70] }).follow(me, { dist: 3.2 })
//   gramps.at('b41').pickUp(sand).give(sand, me)
//   me.at('b7.police').react('confused', { hold: 1.2 })
//   in update():  const d = direct(env, cast); S.apply(d, t); ...cameras...; d.done()
//
// Time anchors: a number (seconds of the whole video), 'b7' (beat 7 starts; beats count from 0 like update()'s index),
// 'b7.police' (the first "police" in beat 7), 'b7.police#2', 'b7.end', any of them + or - seconds: 'b7.police-0.4'.
// An action with no .at() starts when the actor's previous action ends. An action anchored earlier than that cuts the
// previous one short at the anchor (it carries on from wherever it had got to).
import { T, D, cl } from './core.js'
import { fits, navPath } from './game.js'
import { gait } from './direct.js'
import { RIG, PROPS, STREET, prop as makeProp } from './catalog.js'
import { exprOf } from './react.js'
import { resolveTerrain } from './terrain.js'
import { compileSteps, feetAt, roundCorners } from './stage-motion.js'

const DT = 1 / 60
const CAR_SEAT = 1.2   // a car seat's top in the car's own (unscaled) units
const ease3 = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2)
const smooth = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k))
const back = (k) => { k = cl(k); const c = 1.6; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2) }   // ease out with a little overshoot
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const lerpA = (a, b, k) => a + wrap(b - a) * k
const yawTo = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az)
const bare = (w) => String(w).toLowerCase().replace(/[^a-z0-9']/g, '').replace(/'/g, '')
/** 0 -> 1 -> 0 window: rises over [a, b], holds, falls over [c, e]. */
const win = (u, a, b, c, e) => (u <= a || u >= e ? 0 : u < b ? smooth((u - a) / (b - a)) : u <= c ? 1 : 1 - smooth((u - c) / (e - c)))

export function stage(env, opts = {}) {
  const { scene, timeline } = env
  if (!timeline) throw new Error('stage(): this engine has no env.timeline (engine patch 04)')
  const actors = [], props = [], vehicles = [], doors = [], mechanics = [], log = []
  let compiled = false, compiling = false

  // ---------------------------------------------------------------- time
  function when(spec) {
    if (spec == null) return null
    if (typeof spec === 'number') return spec
    if (typeof spec === 'object' && 'global' in spec) return spec.global
    const m = /^b(\d+)(?:\.([^#+\-\s]+)(?:#(\d+))?)?\s*([+-]\s*\d*\.?\d+)?$/i.exec(String(spec).trim())
    if (!m) throw new Error(`stage: can't read the time "${spec}" (use 'b7', 'b7.police', 'b7.police#2+0.3', 'b7.end' or seconds)`)
    const b = timeline.beats[Number(m[1])]; if (!b) throw new Error(`stage: there is no beat ${m[1]} (beats count from 0)`)
    let t = b.start
    if (m[2] === 'end') t = b.start + b.dur
    else if (m[2] && m[2] !== 'start') {
      const hits = b.words.filter((w) => bare(w.word) === bare(m[2])), n = Number(m[3] ?? 1)
      if (!hits[n - 1]) throw new Error(`stage: beat ${m[1]} has no word "${m[2]}"${n > 1 ? ` #${n}` : ''} ("${b.line}")`)
      t = hits[n - 1].start
    }
    return t + (m[4] ? Number(m[4].replace(/\s/g, '')) : 0)
  }

  // ---------------------------------------------------------------- the ground under a point (cached, deterministic)
  const groundCache = new Map(); let groundMeshes = null
  function groundY(x, z) {
    const k = `${x},${z}`
    if (groundCache.has(k)) return groundCache.get(k)
    if (!groundMeshes) { groundMeshes = []; scene.updateMatrixWorld(true); scene.traverse((o) => { if (!o.isMesh || !shown(o) || inside(o, 'castRoot') || inside(o, 'carried') || inside(o, 'vehicle') || inside(o, 'tree') || inside(o, 'photoTree') || inside(o, 'skyDome') || inside(o, 'hill') || o.userData.hill) return; const b = new T.Box3().setFromObject(o); if (b.max.y < 1.2 && b.max.y > -1.5 && (b.max.x - b.min.x) * (b.max.z - b.min.z) > 0.8) groundMeshes.push(o) }) }
    const hit = new T.Raycaster(new T.Vector3(x, 1.25, z), new T.Vector3(0, -1, 0), 0, 3).intersectObjects(groundMeshes, false)[0]
    const y = hit ? hit.point.y : 0
    if (groundCache.size >= 16000) groundCache.clear()
    groundCache.set(k, y); return y
  }

  // ---------------------------------------------------------------- actors
  function actor(c, o = {}) {
    c.staged = true
    const A = { id: o.id ?? c.name, c, track: [], faces: [], gestures: [], looks: [], talks: [], holds: {}, init: null, next: null }
    const [x, z] = o.at ?? [0, 0]
    A.init = { x, z, yaw: D(o.yaw ?? 0), vis: o.exist !== false && !!o.at, mode: 'stand', hold: { L: null, R: null } }
    if (o.exist === false) A.init.vis = false
    if (o.inCar) { const V = o.inCar; Object.assign(A.init, { x: V.init.x, z: V.init.z, yaw: V.init.yaw, vis: true, mode: 'ride', car: V, seat: [-0.85, 0.75, 0.15] }) }   // already sitting in a car (it may drive in)
    A.baseFace = o.face ?? 'neutral'
    const push = (a) => { a.at = A.next; A.next = null; A.track.push(a); compiled = false; return A }
    Object.assign(A, {
      at(spec) { A.next = spec; return A },
      /** Put the actor somewhere instantly (only between shots or out of view: the validator checks). */
      place(p, yaw, { vis = true } = {}) { return push({ kind: 'place', p, yaw, vis }) },
      enter({ from, to, speed = RIG.walk, face } = {}) { return push({ kind: 'enter', from, to, speed, face }) },
      exit({ to, speed = RIG.walk } = {}) { return push({ kind: 'exit', to, speed }) },
      /** Appear by a declared story mechanic (a spawn, magic). The only way to become visible in plain view. */
      spawn(p, yaw = 0, { why = 'spawn' } = {}) { return push({ kind: 'spawn', p, yaw, why }) },
      vanish({ why = 'vanish' } = {}) { return push({ kind: 'vanish', why }) },
      walkTo(p, { speed = RIG.walk, face, stopYaw, run, direct, via = [], walkLead = 0 } = {}) { return push({ kind: 'walk', to: p, speed, face, stopYaw, run, direct, via, walkLead }) },
      runTo(p, o2 = {}) { return A.walkTo(p, { speed: RIG.run, ...o2 }) },
      /** Walk to someone and stop `gap` away, facing them. */
      approach(other, { gap = RIG.handoverGap, speed = RIG.walk } = {}) { return push({ kind: 'approach', other, gap, speed }) },
      /** Follow someone along their own footsteps, `dist` behind, catching up at up to `speed`. */
      follow(other, { dist = 3.2, speed = RIG.hurry, until } = {}) { return push({ kind: 'follow', other, dist, speed, until }) },
      turnTo(target, { dur = 0.45 } = {}) { return push({ kind: 'turn', target, dur }) },
      wait(dur) { return push({ kind: 'wait', dur }) },
      sit(seat, { dur = 0.85 } = {}) { return push({ kind: 'sit', seat, dur }) },
      stand({ dur = 0.7, to } = {}) { return push({ kind: 'stand', dur, to }) },
      pickUp(p, { hand = 'R', dur = 1.0 } = {}) { return push({ kind: 'pickUp', prop: p, hand, dur }) },
      putDown(p, spot, { dur = 1.0 } = {}) { return push({ kind: 'putDown', prop: p, spot, dur }) },
      /** Hand a held prop to someone: both reach to one meeting point; the prop changes hands when the receiver's hand is on it. */
      give(p, other, { dur = 1.4, hand = 'R', precise = false, gap = RIG.handoverGap } = {}) { return push({ kind: 'give', prop: p, other, dur, hand, precise, gap }) },
      eat(p, { bites = 2, dur = 2.2 } = {}) { return push({ kind: 'eat', prop: p, bites, dur }) },
      drink(p, { dur = 1.6 } = {}) { return push({ kind: 'drink', prop: p, dur }) },
      usePhone(p, { dur = 2 } = {}) { return push({ kind: 'phone', prop: p, dur }) },
      openDoor(door, { dur = 0.9 } = {}) { return push({ kind: 'openDoor', door, dur }) },
      knock(door, { dur = 1.0, times = 3 } = {}) { return push({ kind: 'knock', door, dur, times }) },
      getIn(car, { dur = 1.6 } = {}) { return push({ kind: 'getIn', car, dur }) },
      getOut(car, { dur = 1.4, to } = {}) { return push({ kind: 'getOut', car, dur, to }) },
      /** Hold a pose for a while (stillness that means something), or play a named gesture once. */
      gesture(kind, { at, dur = 1.2, side = 'R', target } = {}) { A.gestures.push({ at: at ?? A.next ?? null, kind, dur, side, target }); A.next = null; compiled = false; return A },
      point(target, { at, dur = 1.4, side = 'R' } = {}) { return A.gesture('point', { at, dur, side, target }) },
      face(expr, { at } = {}) { A.faces.push({ at: at ?? A.next, expr, hold: Infinity }); A.next = null; compiled = false; return A },
      /** A reaction: the face (and a small body accent) after a short anticipation, held, then back to the base face. */
      react(expr, { at, hold = 1.3, anticipate = 0.12, back: bk = true } = {}) { A.faces.push({ at: at ?? A.next, expr, hold, anticipate, back: bk, react: true }); A.next = null; compiled = false; return A },
      look(target, { at, until, amt = 1 } = {}) { A.looks.push({ at: at ?? A.next, target, until, amt }); A.next = null; compiled = false; return A },
      talk({ at, until } = {}) { A.talks.push({ at: at ?? A.next, until }); A.next = null; compiled = false; return A },
      /** Wear a prop on the head (a crown, a saucepan helmet): attached to the head socket, no animation. */
      wear(p, { at, socket = 'head' } = {}) { A.track.push({ kind: 'grab', prop: p, hand: socket, at: at ?? A.next }); A.next = null; compiled = false; return A },
      /** Let go of a worn or held prop: it falls in an arc and comes to rest on the ground `to` ([x, z], default a stride ahead). */
      drop(p, { at, to, dur = 0.7 } = {}) { A.track.push({ kind: 'drop', prop: p, to, dur, at: at ?? A.next }); A.next = null; compiled = false; return A },
      /** Plant a held prop upright at a spot (a flag in a lawn). onPlace(t) is called with the moment it touches down. */
      plant(p, spot, { dur = 1.0, onPlace } = {}) { return push({ kind: 'putDown', prop: p, spot, dur, onPlace }) },
      hold(p, hand = 'R', { at } = {}) { A.track.push({ kind: 'grab', prop: p, hand, at: at ?? A.next }); A.next = null; compiled = false; return A },
    })
    actors.push(A); return A
  }

  // ---------------------------------------------------------------- props
  function prop(kind, o = {}) {
    const obj = typeof kind === 'string' ? makeProp(kind, o) : kind
    if (!obj.parent) scene.add(obj)
    const spec = obj.userData.prop ?? PROPS[o.as] ?? { size: [0.5, 0.5, 0.5], grip: { pos: [0, -0.1, 0.3], rot: [0, 0, 0] } }
    const P = { id: o.id ?? obj.name, obj, spec, rest: null, events: [], heldBy: null, scale: o.scale }
    if (o.on) P.rest = restOn(P, o.on, o.yaw ?? 0)
    if (o.heldBy) P.events.push({ t: -1, kind: 'grab', actor: o.heldBy, hand: o.hand ?? 'R' })
    if (o.hidden) P.rest = { ...(P.rest ?? { p: [0, -50, 0], yaw: 0 }), hidden: true }
    /** Show or hide the prop at a time (only at a cut or out of view: the validator checks). */
    P.appear = (at) => { P.events.push({ vis: true, at, hidden: false }); compiled = false; return P }
    P.hide = (at) => { P.events.push({ vis: true, at, hidden: true }); compiled = false; return P }
    props.push(P); compiled = false; return P
  }
  /** A resting place: [x, z] (dropped onto whatever is under it), [x, y, z] (snapped onto the surface if within 0.3) or a set anchor { x, y, z, yaw }. */
  function restOn(P, on, yaw) {
    let [x, y, z] = Array.isArray(on) ? (on.length === 2 ? [on[0], null, on[1]] : on) : [on.x, on.y, on.z]
    yaw = on.yaw ?? yaw
    const top = surfaceTop(x, z, y == null ? 8 : y + 0.6, P.obj)
    if (y == null) y = top
    else if (Math.abs(y - top) > 0.001 && Math.abs(y - top) <= 0.3) { log.push({ kind: 'prop', what: `${P.id} snapped onto its surface`, by: +(top - y).toFixed(2) }); y = top }
    return { p: [x, y, z], yaw: D(yaw) }
  }
  function surfaceTop(x, z, fromY, skip) {
    scene.updateMatrixWorld(true)
    const list = []; scene.traverse((o) => { if (o.isMesh && shown(o) && !inside(o, 'castRoot') && !inside(o, 'skyDome') && !inside(o, 'photoTree') && !(skip && inside(o, null, skip)) && !(o.material?.transparent && o.material?.depthWrite === false)) list.push(o) })
    const hit = new T.Raycaster(new T.Vector3(x, fromY, z), new T.Vector3(0, -1, 0), 0, fromY + 5).intersectObjects(list, false)[0]
    return hit ? hit.point.y : 0
  }

  // ---------------------------------------------------------------- vehicles
  function vehicle(obj, o = {}) {
    if (!obj.parent) scene.add(obj)
    const V = { id: o.id ?? obj.userData.vehicle ?? 'car', obj, track: [], init: null, next: null, door: [] }
    let p
    if (o.park) p = parkSpot(obj, o.park)
    else { const [x, z] = o.at ?? [0, 0]; p = { x, y: o.y ?? groundY(x, z), z, yaw: D(o.yaw ?? 0) } }
    V.init = { ...p, vis: o.exist !== false }
    Object.assign(V, {
      at(spec) { V.next = spec; return V },
      driveTo(to, { speed = 9, park } = {}) { V.track.push({ kind: 'drive', at: V.next, to, speed, park }); V.next = null; compiled = false; return V },
      arrive({ from, to, speed = 9, park } = {}) { V.track.push({ kind: 'arrive', at: V.next, from, to, speed, park }); V.next = null; compiled = false; return V },
      leave({ to, speed = 9 } = {}) { V.track.push({ kind: 'leave', at: V.next, to, speed }); V.next = null; compiled = false; return V },
      place(p, yaw) { V.track.push({ kind: 'place', at: V.next, p, yaw }); V.next = null; compiled = false; return V },
    })
    vehicles.push(V); compiled = false; return V
  }
  /** Park against the kerb: { street, z, side: 'near'|'far', facing: +1 (toward +z) | -1, gap } -> { x, y, z, yaw }. */
  function parkSpot(obj, { street, z, side = 'near', facing, gap } = {}) {
    const st = typeof street === 'object' ? street : (scene.userData.streets ?? findStreets()).find((s) => !street || s.id === street) ?? STREET
    obj.rotation.set(0, 0, 0); obj.updateMatrixWorld(true)
    const sz = new T.Box3().setFromObject(obj).getSize(new T.Vector3()), hw = sz.x / 2
    const near = side === 'near', x = near ? st.kerbs[0] + (gap ?? st.kerbGap) + hw : st.kerbs[1] - (gap ?? st.kerbGap) - hw
    const f = facing ?? (near ? 1 : -1)
    return { x, y: st.road, z, yaw: f > 0 ? 0 : Math.PI }
  }
  function findStreets() { const out = []; scene.traverse((o) => { if (o.userData.streets) for (const s of o.userData.streets) out.push(s) }); return out }

  // ---------------------------------------------------------------- doors (house doors, car doors)
  function door(obj, { open = -80, axis = 'y', handle } = {}) {
    const Dd = { id: obj.name || 'door', obj, open: D(open), axis, handle, events: [], base: obj.rotation[axis] }
    doors.push(Dd); return Dd
  }

  // ================================================================ compile: every track into timed segments
  function compile() {
    if (compiled) return
    scene.updateMatrixWorld(true)
    if (!scene.userData.terrainResolved) { resolveTerrain(scene); scene.userData.terrainResolved = true }
    for (const V of vehicles) compileVehicle(V)
    // Two passes: the second sees everyone's first-pass tracks, so a handover or a follow can refer to someone declared later.
    compiling = true
    try {
      for (let pass = 0; pass < 3; pass++) {
        for (const A of actors) { A.facingPrev = A.facing ?? []; A.pendingPrev = A.pending ?? []; A.ik = []; A.facing = []; A.pending = []; A.attention = [] }
        for (const P of props) { P.timeline = []; for (const e of P.events) { if (e.vis) P.timeline.push({ t: when(e.at), kind: 'vis', hidden: e.hidden }); else if (e.t < 0) P.timeline.push({ t: -1, kind: 'held', actor: e.actor, hand: e.hand }) } }
        const fresh = actors.map((A) => { const segs = []; return { A, segs } })
        for (const { A, segs } of fresh) { const old = A.segs; A.segs = segs; A._prev = old; compileActor(A) }
        for (const P of props) P.timeline.sort((a, b) => a.t - b.t)
      }
    } finally { compiling = false }
    for (const A of actors) compileLayers(A)
    root().userData.mechanics = mechanics
    compiled = true
  }
  const root = () => scene

  function compileVehicle(V) {
    V.segs = []; let s = { ...V.init }, tEnd = -1e9
    for (const a of V.track) {
      const t0 = when(a.at) ?? tEnd
      if (a.kind === 'place') { const [x, z] = a.p; s = { ...s, x, z, y: groundY(x, z) - 0.2 * 0, yaw: D(a.yaw ?? 0), vis: true }; V.segs.push({ t0, t1: t0, end: { ...s }, ev: () => s }); tEnd = t0; continue }
      const from = a.kind === 'arrive' ? a.from : [s.x, s.z]
      let to = a.to, endYaw = null
      if (a.park) { const p = parkSpot(V.obj, a.park); to = [p.x, p.z]; endYaw = p.yaw }
      const traj = drive(from, to, a.speed, a.kind === 'arrive' ? 0 : 1, a.kind === 'leave' ? 0 : 1)
      const start = { ...s, x: from[0], z: from[1], vis: true }
      const fin = traj[traj.length - 1], dur = fin.t
      const seg = { t0, t1: t0 + dur, traj, start, end: { ...s, x: fin.x, z: fin.z, yaw: endYaw ?? fin.yaw, y: s.y, vis: a.kind !== 'leave', dist: fin.dist } }
      seg.ev = (t) => { const q = sampleTraj(traj, t - t0); return { ...s, x: q.x, z: q.z, yaw: q.yaw, vis: t - t0 < dur || a.kind !== 'leave', wheel: q.dist } }
      V.segs.push(seg); s = seg.end; tEnd = seg.t1
    }
    V.end = s
  }
  /** A car's path: straight line with smooth start/stop (accel 6 studs/s^2), heading eased along it. */
  function drive(from, to, v, startSpeed01 = 1, stop = 1) {
    const L = Math.hypot(to[0] - from[0], to[1] - from[1]), yaw = yawTo(from[0], from[1], to[0], to[1]), out = []
    let d = 0, sp = v * startSpeed01, t = 0; const acc = 7
    while (d < L - 1e-3 && t < 120) {
      const left = L - d, vmax = stop ? Math.sqrt(2 * acc * left) : v
      sp = Math.min(v, sp + acc * DT, vmax + 1e-3); d = Math.min(L, d + sp * DT); t += DT
      out.push({ t, x: from[0] + Math.sin(yaw) * d, z: from[1] + Math.cos(yaw) * d, yaw, dist: d, v: sp })
    }
    out.unshift({ t: 0, x: from[0], z: from[1], yaw, dist: 0, v: v * startSpeed01 })
    return out
  }

  // ---------------------------------------------------------------- actor locomotion: sampled trajectories
  /** Sample an eased speed profile along the route, with time-based steering. */
  function locomote(A, route, v, yaw0, { stopYaw = null, walkLead = 0 } = {}) {
    const c = A.c, sc = c.root.scale.x, out = []
    let total = 0; const lens = []
    for (let k = 0; k < route.length - 1; k++) { const L = Math.hypot(route[k + 1][0] - route[k][0], route[k + 1][1] - route[k][1]); lens.push(L); total += L }
    const posAt = (dist) => { let left = dist; for (let k = 0; k < lens.length; k++) { if (left <= lens[k] || k === lens.length - 1) { const f = lens[k] ? Math.min(1, left / lens[k]) : 1, [ax, az] = route[k], [bx, bz] = route[k + 1]; return [ax + (bx - ax) * f, az + (bz - az) * f, Math.atan2(bx - ax, bz - az)] } left -= lens[k] } return [...route[route.length - 1], yaw0] }
    let t = 0, yaw = yaw0
    const h0 = total > 0.05 ? posAt(0)[2] : yaw0, turnFirst = Math.abs(wrap(h0 - yaw0)) > D(50)
    if (turnFirst) {   // turn on the spot (small steps), then go
      const n = Math.ceil((0.3 + Math.abs(wrap(h0 - yaw0)) / Math.PI * 0.25) / DT)
      for (let i = 0; i <= n; i++) { const k = ease3(i / n); out.push({ t, x: route[0][0], z: route[0][1], yaw: lerpA(yaw0, h0, k), dist: 0, v: 0, phase: 0, turn: Math.sin(k * Math.PI * 2) }); t += DT }
      yaw = h0; t -= DT
    } else out.push({ t, x: route[0][0], z: route[0][1], yaw, dist: 0, v: 0, phase: 0 })
    const ramp = Math.min(1, total / (v * 0.36)), up = 0.32 * ramp, down = 0.4 * ramp
    const walkSpeed = Math.min(v, RIG.walk), rise = 0.54
    const lead = walkLead > 0 && v > walkSpeed && total > walkSpeed * (up / 2 + walkLead) + (walkSpeed + v) * rise / 2 + v * down / 2
    const leadTime = lead ? walkLead : 0, blendTime = lead ? rise : 0
    const launchSpeed = lead ? walkSpeed : v
    const launchEnd = up + leadTime + blendTime
    const launchDist = launchSpeed * (up / 2 + leadTime) + (launchSpeed + v) * blendTime / 2
    const dur = launchEnd + (total - launchDist) / v + down / 2, tStart = t
    const integral = (u) => u ** 3 * (1 - u / 2) // integral of smoothstep
    const runWeight = (speed) => smooth((speed - RIG.walk) / (RIG.run - RIG.walk))
    for (let i = 1; total > 1e-6 && (i - 1) * DT < dur; i++) {
      const u = Math.min(i * DT, dur), left = dur - u
      let sp, d
      if (u < up) {
        sp = launchSpeed * smooth(u / up)
        d = launchSpeed * up * integral(u / up)
      } else if (u < launchEnd) {
        const k = cl((u - up - leadTime) / blendTime)
        sp = launchSpeed + (v - launchSpeed) * smooth(k)
        d = launchSpeed * (u - up / 2) + (v - launchSpeed) * blendTime * integral(k)
      } else if (left < down) {
        sp = v * smooth(left / down)
        d = total - v * down * integral(left / down)
      } else {
        sp = v
        d = launchDist + v * (u - launchEnd)
      }
      const [x, z, h] = posAt(d), [, , ahead] = posAt(Math.min(total, d + 0.12 * sp))
      const delta = wrap(lerpA(h, ahead, 0.55) - yaw), dt = tStart + u - t
      yaw += cl(delta * (1 - Math.exp(-dt / 0.075)), -D(360) * dt, D(360) * dt)
      t = tStart + u
      out.push({ t, x, z, yaw, dist: d, v: sp, amp: gait(c, Math.max(0.05, sp)).amp, run: runWeight(sp) })
    }
    if (stopYaw != null && Math.abs(wrap(stopYaw - yaw)) > D(0.5)) {
      const y0 = yaw, n = Math.ceil(0.35 / DT), [x, z] = route[route.length - 1]
      for (let i = 1; i <= n; i++) { t += DT; out.push({ t, x, z, yaw: lerpA(y0, stopYaw, smooth(i / n)), dist: total, v: 0, turn: Math.sin((i / n) * Math.PI * 2) }) }
    }
    return out
  }
  function sampleTraj(tr, u) {
    if (u <= 0) return tr[0]; const last = tr[tr.length - 1]; if (u >= last.t) return last
    let lo = 0, hi = tr.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tr[m].t <= u) lo = m; else hi = m }
    const a = tr[lo], b = tr[hi], f = (u - a.t) / (b.t - a.t || 1)
    const blend = (key) => (a[key] ?? 0) + ((b[key] ?? 0) - (a[key] ?? 0)) * f
    return { t: u, x: blend('x'), z: blend('z'), yaw: lerpA(a.yaw, b.yaw, f), dist: blend('dist'), v: blend('v'), phase: blend('phase'), amp: blend('amp'), run: blend('run'), turn: blend('turn') }
  }
  function brakeAtCut(seg, end) {
    const traj = seg.traj, duration = end - seg.t0
    if (!traj || duration <= 0 || duration >= traj.at(-1).t) return
    const brake = Math.min(duration, 0.26), start = duration - brake, ev = seg.ev
    const warp = (u) => {
      const k = cl((u - start) / brake)
      return u + brake * k * k * (1 - k)
    }
    seg.ev = (t) => ev(seg.t0 + warp(t - seg.t0))
    seg.traj = traj.filter((p) => p.t < start)
    const n = Math.ceil(brake / DT)
    for (let i = 0; i <= n; i++) {
      const k = i / n, t = start + brake * k, p = sampleTraj(traj, warp(t))
      seg.traj.push({ ...p, t, v: p.v * (1 + 2 * k - 3 * k * k) })
    }
  }
  // a route always starts exactly where the actor stands and ends exactly at the goal (navPath snaps to its grid)
  const route = (A, from, to, { direct = false, via = [] } = {}) => {
    const sc = A.c.root.scale.x
    const points = [from, ...via, to], r = [from]
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i]
      if (!direct) r.push(...navPath(scene, a[0], a[1], b[0], b[1], sc, 0).slice(1, -1))
      r.push(b)
    }
    return roundCorners(r, 2.6 * sc, ([x, z]) => fits(scene, x, 0, z, sc * 1.08))
  }

  function compileActor(A) {
    let s = { ...A.init, hold: { ...A.init.hold } }, tEnd = -1e9
    for (const P of props) for (const e of P.timeline) if (e.t < 0 && e.actor === A) s.hold[e.hand] = P
    const segs = A.segs
    const addSeg = (seg) => { segs.push(seg); tEnd = seg.t1; s = { ...seg.end, hold: { ...seg.end.hold } } }
    const still = (st) => () => ({ ...st })
    // turns asked of this actor by someone else's action (a handover: turn to the giver), done while they stand idle
    const reqs = (A.facingPrev ?? []).slice().sort((p, q) => p.t0 - q.t0), done = new Set()
    const idleTurns = (upTo) => {
      for (const f of reqs) {
        if (done.has(f) || f.t0 >= upTo) continue
        done.add(f); const ts = Math.max(f.t0, tEnd); if (ts >= upTo || ts > f.t1 || s.vis === false || s.mode !== 'stand') continue
        const y0 = s.yaw, y1 = yawTo(s.x, s.z, f.toward[0], f.toward[1]); if (Math.abs(wrap(y1 - y0)) < D(10)) continue
        const st0 = { ...s, hold: { ...s.hold } }, dur = 0.3 + (Math.abs(wrap(y1 - y0)) / Math.PI) * 0.35
        addSeg({ t0: ts, t1: ts + dur, end: { ...st0, yaw: y1 }, kind: 'turn', ev: (tt) => { const k = ease3((tt - ts) / dur); return { ...st0, yaw: lerpA(y0, y1, k), turn: k > 0 && k < 1 ? Math.sin(k * Math.PI * 2) : 0 } } })
      }
    }
    for (const a of A.track) {
      let t0 = when(a.at); if (t0 != null) idleTurns(t0); if (t0 == null) t0 = tEnd
      if (t0 < tEnd && segs.length) {   // cut the previous action short where it had got to
        const prev = segs[segs.length - 1], cutState = prev.ev(t0)
        brakeAtCut(prev, t0)
        prev.t1 = t0; s = { ...s, ...pick(cutState), hold: s.hold }; tEnd = t0
      }
      if (t0 < -1e8) t0 = 0
      const st = { ...s, hold: { ...s.hold } }
      switch (a.kind) {
        case 'place': { const [x, z] = a.p; const e = { ...st, x, z, yaw: D(a.yaw ?? 0), vis: a.vis, mode: 'stand' }; addSeg({ t0, t1: t0, end: e, ev: still(e), kind: 'place' }); break }
        case 'spawn': { const [x, z] = a.p; const e = { ...st, x, z, yaw: D(a.yaw), vis: true, mode: 'stand' }; mechanics.push({ who: A.id, t0: t0 - 0.05, t1: t0 + 0.6, kind: a.why }); addSeg({ t0, t1: t0, end: e, ev: still(e), kind: 'spawn' }); break }
        case 'vanish': { const e = { ...st, vis: false }; mechanics.push({ who: A.id, t0: t0 - 0.05, t1: t0 + 0.6, kind: a.why }); addSeg({ t0, t1: t0, end: e, ev: still(e), kind: 'vanish' }); break }
        case 'wait': { addSeg({ t0, t1: t0 + a.dur, end: st, ev: still(st), kind: 'wait' }); break }
        case 'enter': case 'walk': case 'exit': case 'approach': {
          let from = [st.x, st.z], to = a.to, stopYaw = a.stopYaw != null ? D(a.stopYaw) : null
          if (a.kind === 'enter') { from = a.from; st.x = from[0]; st.z = from[1]; st.vis = true; st.yaw = yawTo(from[0], from[1], to[0], to[1]) }
          if (a.kind === 'approach') {
            const q = a.other.stateAt ? a.other.stateAt(t0) : { x: a.other[0], z: a.other[1] }
            const dx = q.x - st.x, dz = q.z - st.z, L = Math.hypot(dx, dz)
            to = L <= a.gap ? from : [q.x - dx / L * a.gap, q.z - dz / L * a.gap]
            stopYaw = L > 0.01 ? yawTo(from[0], from[1], q.x, q.z) : st.yaw
          }
          const tr = locomote(A, route(A, from, to, a), a.speed, st.yaw, { stopYaw, walkLead: a.walkLead })
          const fin = tr[tr.length - 1], end = { ...st, x: fin.x, z: fin.z, yaw: fin.yaw, vis: a.kind !== 'exit', mode: 'stand' }
          addSeg({ t0, t1: t0 + fin.t, end, kind: a.kind, traj: tr, ev: (t) => { const q = sampleTraj(tr, t - t0); return { ...st, x: q.x, z: q.z, yaw: q.yaw, vis: a.kind !== 'exit' || t - t0 < fin.t, mode: q.v > 0.02 || q.turn ? 'walk' : 'stand', phase: q.phase, amp: q.amp, run: q.run, turn: q.turn } } })
          if (a.kind === 'approach') {
            const look = { t: Math.max(t0, tEnd - 0.9), t1: tEnd + 0.9, amt: 1, target: a.other }
            A.attention.push(look)
            a.other.attention?.push({ ...look, t: look.t + 0.12, target: A })
          }
          break
        }
        case 'follow': {
          const o = a.other; if (!o.segs) throw new Error(`stage: ${A.id} follows ${o.id}, who must be declared first`)
          const tStop = when(a.until) ?? Math.max(o.endTime(), t0) + 3
          // the leader's footsteps from t0, preceded by the follower's own position, as one polyline with arc lengths
          const pts = [[st.x, st.z]], arc = [0]; let leaderArc0 = null
          for (let t = t0; t <= tStop + 1e-6; t += DT) { const q = o.stateAt(t), [px, pz] = pts[pts.length - 1], L = Math.hypot(q.x - px, q.z - pz); if (L > 0.02) { pts.push([q.x, q.z]); arc.push(arc[arc.length - 1] + L) } if (leaderArc0 == null) leaderArc0 = arc[arc.length - 1] }
          const leaderArc = (t) => { const q = o.stateAt(t); let best = arc.length - 1, bd = 1e9; for (let k = Math.max(0, arc.length - 1); k >= 0; k--) { const dd = Math.hypot(pts[k][0] - q.x, pts[k][1] - q.z); if (dd < bd) { bd = dd; best = k } if (dd < 0.05) break } return arc[best] }
          const at = (sArc) => { let k = 1; while (k < arc.length && arc[k] < sArc) k++; if (k >= arc.length) return [...pts[pts.length - 1], null]; const f = (sArc - arc[k - 1]) / (arc[k] - arc[k - 1] || 1); return [pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * f, pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * f, Math.atan2(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1])] }
          const tr = []; let f = 0, phase = 0, yaw = st.yaw, sp = 0
          for (let t = t0, i = 0; t <= tStop + 1e-6; t += DT, i++) {
            const want = Math.max(0, leaderArc(t) - a.dist), nf = Math.max(f, Math.min(want, f + a.speed * DT)), step = nf - f; sp = step / DT; f = nf
            const [x, z, h] = at(f); if (h != null && step > 1e-3) yaw += Math.max(-D(420) * DT, Math.min(D(420) * DT, wrap(h - yaw)))
            if (step > 0) phase += (Math.PI * step) / Math.max(0.05, sp / Math.min(3.2, 1.25 + 0.2 * sp))
            tr.push({ t: t - t0, x, z, yaw, dist: f, v: sp, phase, amp: gait(A.c, Math.max(0.05, sp)).amp * Math.min(1, sp / 1.2), run: cl((sp - 2.8) / 2.2) })
          }
          // smooth the speed a little so a follower doesn't start and stop with the leader's every footstep
          const fin = tr[tr.length - 1], end = { ...st, x: fin.x, z: fin.z, yaw: fin.yaw, vis: true, mode: 'stand' }
          addSeg({ t0, t1: tStop, end, kind: 'follow', traj: tr, ev: (t) => { const q = sampleTraj(tr, t - t0); return { ...st, x: q.x, z: q.z, yaw: q.yaw, vis: true, mode: q.v > 0.05 ? 'walk' : 'stand', phase: q.phase, amp: q.amp, run: q.run } } })
          break
        }
        case 'turn': {
          const y0 = st.yaw, tgt = a.target, y1 = typeof tgt === 'number' ? D(tgt) : (() => { const q = tgt.stateAt ? tgt.stateAt(t0) : { x: tgt[0], z: tgt[1] }; return yawTo(st.x, st.z, q.x, q.z) })()
          const e = { ...st, yaw: y1 }
          addSeg({ t0, t1: t0 + a.dur, end: e, kind: 'turn', ev: (t) => { const k = ease3((t - t0) / a.dur); return { ...st, yaw: lerpA(y0, y1, k), mode: 'stand', turn: k > 0 && k < 1 ? Math.sin(k * Math.PI * 2) : 0 } } })
          break
        }
        case 'sit': {
          const seat = a.seat, yaw = D(seat.yaw ?? 0), app = [seat.x + Math.sin(yaw) * 1.25, seat.z + Math.cos(yaw) * 1.25]
          let t = t0
          if (Math.hypot(app[0] - st.x, app[1] - st.z) > 0.15) {   // walk to the front of the seat first, turning to sit
            const tr = locomote(A, route(A, [st.x, st.z], app), RIG.walk, st.yaw, { stopYaw: yaw }), fin = tr[tr.length - 1], e = { ...st, x: fin.x, z: fin.z, yaw: fin.yaw }
            const st0 = { ...st }
            const tw = t; addSeg({ t0: t, t1: t + fin.t, end: e, kind: 'walk', traj: tr, ev: (tt) => { const q = sampleTraj(tr, tt - tw); return { ...st0, x: q.x, z: q.z, yaw: q.yaw, mode: q.v > 0.02 || q.turn ? 'walk' : 'stand', phase: q.phase, amp: q.amp, run: 0, turn: q.turn } } })
            t += fin.t; Object.assign(st, e)
          } else if (Math.abs(wrap(st.yaw - yaw)) > D(8)) {
            const y0 = st.yaw, st0 = { ...st }, tw = t; addSeg({ t0: t, t1: t + 0.4, end: { ...st, yaw }, kind: 'turn', ev: (tt) => { const k = ease3((tt - tw) / 0.4); return { ...st0, yaw: lerpA(y0, yaw, k), turn: Math.sin(k * Math.PI * 2) } } }); t += 0.4; st.yaw = yaw
          }
          const from = [st.x, st.z], st1 = { ...st }
          const feet = A.c.plantFeet ? ['L', 'R'].map((side) => {
            const offset = A.c.joints.hip[side].position.x * A.c.root.scale.x
            const x = from[0] + Math.cos(yaw) * offset, z = from[1] - Math.sin(yaw) * offset
            return [x, groundY(x, z), z]
          }) : null
          const e = { ...st, x: seat.x, z: seat.z, yaw, mode: 'sit', sitK: 1, seatY: seat.y, seatFeet: feet, standSpot: from }
          const tw = t; addSeg({ t0: t, t1: t + a.dur, end: e, kind: 'sit', ev: (tt) => { const u = (tt - tw) / a.dur, k = smooth((u - 0.12) / 0.88), travel = smooth(u / 0.82); return { ...st1, x: from[0] + (seat.x - from[0]) * travel, z: from[1] + (seat.z - from[1]) * travel, yaw, mode: 'sit', sitK: k, seatLean: win(u, 0, 0.28, 0.43, 1), seatY: seat.y, seatFeet: feet, standSpot: from } } })
          break
        }
        case 'stand': {
          const yaw = st.yaw, to = a.to ?? st.standSpot ?? [st.x + Math.sin(yaw) * 1.25, st.z + Math.cos(yaw) * 1.25], from = [st.x, st.z], st1 = { ...st, seatFeet: a.to ? null : st.seatFeet }
          const e = { ...st, x: to[0], z: to[1], mode: 'stand', sitK: 0, seatFeet: null, standSpot: null }
          addSeg({ t0, t1: t0 + a.dur, end: e, kind: 'stand', ev: (tt) => { const u = (tt - t0) / a.dur, k = 1 - smooth((u - 0.16) / 0.84), travel = smooth((u - 0.1) / 0.85); return { ...st1, x: from[0] + (to[0] - from[0]) * travel, z: from[1] + (to[1] - from[1]) * travel, mode: 'sit', sitK: k, seatLean: win(u, 0, 0.23, 0.44, 1) } } })
          break
        }
        case 'drop': {   // no time taken from the actor: the prop falls while they carry on
          const P = a.prop, hand = Object.keys(st.hold).find((h) => st.hold[h] === P) ?? 'head'
          const fwd = [st.x + Math.sin(st.yaw) * 1.4, st.z + Math.cos(st.yaw) * 1.4], to = a.to ?? fwd
          P.timeline.push({ t: t0, kind: 'fall', from: { actor: A, hand }, at: [to[0], surfaceTop(to[0], to[1], 8, P.obj), to[1]], yaw: st.yaw + 0.6, dur: a.dur })
          st.hold[hand] = null; addSeg({ t0, t1: t0, end: { ...st }, ev: still({ ...st }), kind: 'drop' }); break
        }
        case 'grab': {   // already holding it (from before the shot): no animation
          const P = a.prop; P.timeline.push({ t: t0, kind: 'held', actor: A, hand: a.hand }); st.hold[a.hand] = P
          addSeg({ t0, t1: t0, end: st, ev: still(st), kind: 'grab' }); break
        }
        case 'pickUp': case 'putDown': {
          const P = a.prop, hand = a.hand ?? 'R', pick = a.kind === 'pickUp'
          const target = pick ? propRestPoint(P, t0) : spotPoint(a.spot)
          let t = t0
          // step up to it if out of reach
          const dx = target[0] - st.x, dz = target[2] - st.z, L = Math.hypot(dx, dz)
          const ks = A.c.root.scale.x   // reach scales with the body (minis stand closer)
          if (L > 2.0 * ks || L < 0.6 * ks) { const to = [target[0] - (dx / (L || 1)) * 1.5 * ks, target[2] - (dz / (L || 1)) * 1.5 * ks], tr = locomote(A, route(A, [st.x, st.z], to), RIG.walk, st.yaw, { stopYaw: yawTo(to[0], to[1], target[0], target[2]) }), fin = tr[tr.length - 1], st0 = { ...st }, tw = t
            addSeg({ t0: t, t1: t + fin.t, end: { ...st, x: fin.x, z: fin.z, yaw: fin.yaw }, kind: 'walk', traj: tr, ev: (tt) => { const q = sampleTraj(tr, tt - tw); return { ...st0, x: q.x, z: q.z, yaw: q.yaw, mode: q.v > 0.02 || q.turn ? 'walk' : 'stand', phase: q.phase, amp: q.amp, run: 0, turn: q.turn } } }); t += fin.t; Object.assign(st, { x: fin.x, z: fin.z, yaw: fin.yaw }) }
          else if (Math.abs(wrap(yawTo(st.x, st.z, target[0], target[2]) - st.yaw)) > D(25)) { const y0 = st.yaw, y1 = yawTo(st.x, st.z, target[0], target[2]), st0 = { ...st }, tw = t; addSeg({ t0: t, t1: t + 0.35, end: { ...st, yaw: y1 }, kind: 'turn', ev: (tt) => ({ ...st0, yaw: lerpA(y0, y1, ease3((tt - tw) / 0.35)) }) }); t += 0.35; st.yaw = y1 }
          const tc = t + a.dur * 0.5, low = cl((2.9 - target[1]) / 2.2)
          A.ik.push({ t0: t, t1: t + a.dur, hand, w: (tt) => win((tt - t) / a.dur, 0, 0.45, 0.52, 1), target: () => new T.Vector3(...target), lean: low })
          if (pick) { P.timeline.push({ t: tc, kind: 'held', actor: A, hand, blend: 0.12, fromRest: true }); st.hold[hand] = P }
          else { const ground = a.onPlace ? [target[0], surfaceTop(target[0], target[2], 8, P.obj), target[2]] : target; P.timeline.push({ t: tc, kind: 'rest', at: ground, yaw: st.yaw, blend: a.onPlace ? 0.35 : 0.12 }); st.hold[hand] = null; a.onPlace?.(tc) }
          const e = { ...st }
          addSeg({ t0: t, t1: t + a.dur, end: e, kind: a.kind, ev: still(e) }); break
        }
        case 'give': {
          const P = a.prop, R = a.other, hand = Object.keys(st.hold).find((h) => st.hold[h] === P) ?? a.hand
          let t = t0
          { const busy = segsOf(R).find((sg) => sg.t0 <= t + 1e-6 && sg.t1 > t && /walk|approach|enter|follow|turn|sit|stand/.test(sg.kind)); if (busy) { addSeg({ t0: t, t1: busy.t1, end: { ...st }, ev: still({ ...st }), kind: 'wait' }); t = busy.t1 } }   // someone walking up: wait for them
          const q = R.stateAt(t), L = Math.hypot(q.x - st.x, q.z - st.z)
          if (L > a.gap + 0.35) {   // close the distance first
            const ux = (q.x - st.x) / L, uz = (q.z - st.z) / L, to = [q.x - ux * a.gap, q.z - uz * a.gap], tr = locomote(A, route(A, [st.x, st.z], to), RIG.walk, st.yaw, { stopYaw: yawTo(to[0], to[1], q.x, q.z) }), fin = tr[tr.length - 1], st0 = { ...st }, tw = t
            addSeg({ t0: t, t1: t + fin.t, end: { ...st, x: fin.x, z: fin.z, yaw: fin.yaw }, kind: 'walk', traj: tr, ev: (tt) => { const qq = sampleTraj(tr, tt - tw); return { ...st0, x: qq.x, z: qq.z, yaw: qq.yaw, mode: qq.v > 0.02 || qq.turn ? 'walk' : 'stand', phase: qq.phase, amp: qq.amp, run: 0, turn: qq.turn } } }); t += fin.t; Object.assign(st, { x: fin.x, z: fin.z, yaw: fin.yaw })
          } else if (Math.abs(wrap(yawTo(st.x, st.z, q.x, q.z) - st.yaw)) > D(15)) { const y0 = st.yaw, y1 = yawTo(st.x, st.z, q.x, q.z), st0 = { ...st }, tw = t; addSeg({ t0: t, t1: t + 0.35, end: { ...st, yaw: y1 }, kind: 'turn', ev: (tt) => ({ ...st0, yaw: lerpA(y0, y1, ease3((tt - tw) / 0.35)), turn: Math.sin(ease3((tt - tw) / 0.35) * Math.PI * 2) }) }); t += 0.35; st.yaw = y1 }
          const rq = R.stateAt(t), rs = R.c.root.scale.x, gs = A.c.root.scale.x
          // the hands meet between the two shoulders that face each other: the giver's holding hand and the receiver's hand
          // on that side (facing each other, my right is opposite your left). The midpoint of the bodies is out of reach.
          const shW = (Act, q2, h) => { const sx = (Act.c.joints?.sh?.[h]?.position.x ?? (h === 'L' ? 1.5 : -1.5)) * Act.c.root.scale.x; return [q2.x + Math.cos(q2.yaw) * sx, q2.z - Math.sin(q2.yaw) * sx] }
          const gSh = shW(A, st, hand), busyR = heldAt(R, t)
          const rHand = ['L', 'R'].filter((h) => !busyR[h]).sort((h1, h2) => { const p1 = shW(R, rq, h1), p2 = shW(R, rq, h2); return Math.hypot(p1[0] - gSh[0], p1[1] - gSh[1]) - Math.hypot(p2[0] - gSh[0], p2[1] - gSh[1]) })[0] ?? 'R'
          const rSh = shW(R, rq, rHand)
          const M = new T.Vector3((gSh[0] + rSh[0]) / 2, 3.15 * Math.min(rs, gs) + (st.mode === 'sit' || rq.mode === 'sit' ? -0.9 : 0), (gSh[1] + rSh[1]) / 2)
          const dur = a.dur, ts = t + dur * 0.5
          // On wide props, reach for opposite edges so both hands have room.
          const spread = a.precise && P.spec.size?.[2] < 0.15 ? Math.min(0.24, P.spec.size[0] * 0.24) : 0
          const between = new T.Vector3(rq.x - st.x, 0, rq.z - st.z).normalize()
          const fromGrip = M.clone().addScaledVector(between, -spread), toGrip = M.clone().addScaledVector(between, spread)
          A.ik.push({ t0: t, t1: t + dur, hand, w: (tt) => win((tt - t) / dur, 0, 0.38, 0.58, 0.95), target: () => fromGrip, precise: a.precise })
          R.ik.push({ t0: t + dur * 0.12, t1: t + dur, hand: rHand, w: (tt) => win((tt - t) / dur, 0.12, 0.46, 0.62, 1.0), target: () => toGrip, receive: true, precise: a.precise })
          P.timeline.push({ t: ts, kind: 'held', actor: R, hand: rHand, blend: 0.14, from: A })
          R.pending = (R.pending ?? []); R.pending.push({ t: ts, P, hand: rHand })
          // the receiver turns to face the giver if needed (a short turn layered on the receiver's track)
          R.facing = (R.facing ?? []); R.facing.push({ t0: t, t1: t + dur, toward: [st.x, st.z] })
          st.hold[hand] = null
          const e = { ...st }; addSeg({ t0: t, t1: t + dur, end: e, kind: 'give', ev: still(e) }); break
        }
        case 'eat': case 'drink': case 'phone': {
          const P = a.prop, dur = a.dur, bites = a.bites ?? 1
          let t = t0
          const recv = (A.pendingPrev ?? []).find((q) => q.P === P && q.t + 0.45 > t)   // being handed it: start once it's in hand
          if (recv && !Object.values(st.hold).includes(P)) { const tr = recv.t + 0.45 + 0.25; addSeg({ t0: t, t1: tr, end: { ...st }, ev: still({ ...st }), kind: 'wait' }); t = tr }
          const hand = Object.keys(st.hold).find((h) => st.hold[h] === P) ?? recv?.hand ?? 'R'
          const headPt = (tt) => { const c = A.c; c.root.updateMatrixWorld(true); const h = c.parts.head.getWorldPosition(new T.Vector3()), f = new T.Vector3(Math.sin(c.root.rotation.y), 0, Math.cos(c.root.rotation.y)); return a.kind === 'phone' ? h.addScaledVector(f, 1.35).add(new T.Vector3(0, -0.55, 0)) : h.addScaledVector(f, 0.78).add(new T.Vector3(0, -0.42, 0)) }
          const w = a.kind === 'phone' ? (tt) => win((tt - t) / dur, 0, 0.18, 0.86, 1) : (tt) => { const u = (tt - t) / dur; if (u <= 0 || u >= 1) return 0; const k = (u * bites) % 1; return k < 0.35 ? smooth(k / 0.35) : k < 0.6 ? 1 : 1 - smooth((k - 0.6) / 0.4) }
          A.ik.push({ t0: t, t1: t + dur, hand, w, target: headPt, chew: a.kind === 'eat', look: a.kind === 'phone' ? 12 : 0 })
          if (a.kind === 'eat') P.timeline.push({ t, kind: 'bite', actor: A, dur, bites })
          const e = { ...st }; addSeg({ t0: t, t1: t + dur, end: e, kind: a.kind, ev: still(e) }); break
        }
        case 'knock': case 'openDoor': {
          const Dd = a.door, hp = Dd.handle ?? [0, 3.3, 0], t = t0, dur = a.dur
          const target = () => new T.Vector3(...(typeof hp === 'function' ? hp() : hp))
          const w = a.kind === 'knock' ? (tt) => { const u = (tt - t) / dur; return u <= 0 || u >= 1 ? 0 : u < 0.2 ? smooth(u / 0.2) : u > 0.85 ? 1 - smooth((u - 0.85) / 0.15) : 0.82 + 0.18 * Math.abs(Math.sin((u - 0.2) / 0.65 * Math.PI * a.times)) } : (tt) => win((tt - t) / dur, 0, 0.35, 0.6, 1)
          A.ik.push({ t0: t, t1: t + dur, hand: 'R', w, target })
          if (a.kind === 'openDoor') Dd.events.push({ t: t + dur * 0.35, dur: dur * 0.6, to: 1 })
          const e = { ...st }; addSeg({ t0: t, t1: t + dur, end: e, kind: a.kind, ev: still(e) }); break
        }
        case 'getIn': case 'getOut': {
          const V = a.car, t = t0, inn = a.kind === 'getIn', seatL = [-0.85, 0.75, 0.15]
          const vs = vehicleStateAt(V, t), sc = V.obj.scale.x, side = [-(1.65 * sc + 1.3), 0, 0.3 * sc]
          const outer = carLocal(V, vs, side), seatW = carLocal(V, vs, [seatL[0] * sc, 0, seatL[2] * sc])
          if (inn) {
            let tt = t
            if (Math.hypot(outer[0] - st.x, outer[2] - st.z) > 0.2) { const tr = locomote(A, route(A, [st.x, st.z], [outer[0], outer[2]]), RIG.walk, st.yaw, { stopYaw: vs.yaw + Math.PI / 2 }), fin = tr[tr.length - 1], st0 = { ...st }
              addSeg({ t0: tt, t1: tt + fin.t, end: { ...st, x: fin.x, z: fin.z, yaw: fin.yaw }, kind: 'walk', traj: tr, ev: (q2) => { const q = sampleTraj(tr, q2 - tt); return { ...st0, x: q.x, z: q.z, yaw: q.yaw, mode: q.v > 0.02 || q.turn ? 'walk' : 'stand', phase: q.phase, amp: q.amp, run: 0, turn: q.turn } } }); tt += fin.t; Object.assign(st, { x: fin.x, z: fin.z, yaw: fin.yaw }) }
            V.door.push({ t: tt, dur: a.dur, kind: 'inout' })
            const from = [st.x, st.z], y0 = st.yaw, st1 = { ...st }, e = { ...st, mode: 'ride', car: V, seat: seatL, vis: true }
            addSeg({ t0: tt, t1: tt + a.dur, end: e, kind: 'getIn', ev: (q2) => { const k = ease3(cl((q2 - tt) / a.dur * 1.25 - 0.15)); if (k >= 1) return { ...e }; const vsn = vehicleStateAt(V, q2), sw = carLocal(V, vsn, [seatL[0] * sc, 0, seatL[2] * sc]); return { ...st1, x: from[0] + (sw[0] - from[0]) * k, z: from[1] + (sw[2] - from[1]) * k, yaw: lerpA(y0, vsn.yaw, k), mode: 'sit', sitK: k, seatY: (vsn.y ?? 0) + CAR_SEAT * sc } } })
          } else {
            const to = a.to ?? [outer[0], outer[2]]
            V.door.push({ t, dur: a.dur, kind: 'inout' })
            const st1 = { ...st }, e = { ...st, x: to[0], z: to[1], yaw: vs.yaw + Math.PI / 2 * -1, mode: 'stand', car: null, vis: true, sitK: 0 }
            addSeg({ t0: t, t1: t + a.dur, end: e, kind: 'getOut', ev: (q2) => { const k = ease3(cl((q2 - t) / a.dur * 1.25)); const vsn = vehicleStateAt(V, q2), sw = carLocal(V, vsn, [seatL[0] * sc, 0, seatL[2] * sc]); return { ...st1, car: null, x: sw[0] + (to[0] - sw[0]) * k, z: sw[2] + (to[1] - sw[2]) * k, yaw: lerpA(vsn.yaw, vsn.yaw - Math.PI / 2, k), mode: k < 1 ? 'sit' : 'stand', sitK: 1 - k, seatY: (vsn.y ?? 0) + CAR_SEAT * sc } } })
          }
          break
        }
        default: throw new Error(`stage: unknown action "${a.kind}"`)
      }
    }
    idleTurns(Infinity)
    A.end = s
  }
  const pick = (q) => ({ x: q.x, z: q.z, yaw: q.yaw, vis: q.vis, mode: q.mode === 'walk' ? 'stand' : q.mode, sitK: q.sitK, seatY: q.seatY, seatFeet: q.seatFeet, standSpot: q.standSpot, car: q.car, seat: q.seat })
  function propRestPoint(P, t) {
    let r = P.rest
    for (const e of P.timeline) if (e.t <= t && e.kind === 'rest') r = { p: e.at, yaw: e.yaw }
    const g = P.spec.grip?.pos ?? [0, 0, 0], h = P.spec.size?.[1] ?? 0.3
    return r ? [r.p[0], r.p[1] + Math.min(h, 0.5) * 0.6, r.p[2]] : [0, 0, 0]
  }
  const spotPoint = (spot) => (Array.isArray(spot) ? (spot.length === 3 ? spot : [spot[0], surfaceTop(spot[0], spot[1], 8), spot[1]]) : [spot.x, spot.y, spot.z])
  function vehicleStateAt(V, t) { if (!V.segs) compileVehicle(V); let cur = V.init; for (const sg of V.segs) { if (t < sg.t0) break; cur = t <= sg.t1 ? sg.ev(t) : sg.end } return cur }
  function carLocal(V, vs, [lx, ly, lz]) { const c = Math.cos(vs.yaw), s = Math.sin(vs.yaw); return [vs.x + lx * c + lz * s, (vs.y ?? 0) + ly, vs.z - lx * s + lz * c] }

  function compileLayers(A) {
    A.faces.forEach((f) => { f.t = when(f.at) ?? 0 }); A.faces.sort((a, b) => a.t - b.t)
    A.looks.forEach((l) => { l.t = when(l.at) ?? 0; l.t1 = when(l.until) ?? Infinity })
    A.talks.forEach((l) => { l.t = when(l.at) ?? 0; l.t1 = when(l.until) ?? l.t + 2 })
    A.gestures.forEach((g) => { g.t = when(g.at) ?? 0 })
    for (const seg of A.segs) {
      if (!A.c.plantFeet || seg.t1 <= seg.t0) continue
      const tr = seg.traj ?? (seg.kind === 'turn' ? [seg.t0, seg.t1].map((t) => ({ ...seg.ev(t), t: t - seg.t0, dist: 0 })) : null)
      if (tr) seg.steps = compileSteps(tr, A.c, groundY)
    }
  }

  // ---------------------------------------------------------------- queries
  function segsOf(A) { return A.segs?.length || !A._prev ? A.segs ?? [] : A._prev }
  function stateAt(A, t, includeMotion = false) {
    let cur = { ...A.init }
    const segs = segsOf(A)   // mid-compile: someone not yet re-planned uses last pass
    for (const sg of segs) {
      if (t < sg.t0) break
      cur = t <= sg.t1 ? sg.ev(t) : { ...sg.end }
      if (includeMotion && t <= sg.t1 && sg.steps) {
        cur.motion = sg
        cur.sample = sg.traj ? sampleTraj(sg.traj, t - sg.t0) : null
      }
    }
    return cur
  }
  for (const k of ['stateAt', 'endTime', 'freeHand']) void k
  const decorate = (A) => {
    A.stateAt = (t) => { if (!compiling) compile(); return stateAt(A, t) }
    A.endTime = () => { const sg = A.segs?.length ? A.segs : A._prev ?? []; return sg.length ? sg[sg.length - 1].t1 : 0 }
    A.freeHand = (t) => { const h = heldAt(A, t); return !h.R ? 'R' : !h.L ? 'L' : 'R' }
    A.holding = (t) => heldAt(A, t)
    return A
  }
  const _actor = actor
  function heldAt(A, t) { const out = { L: null, R: null }; for (const P of props) { const s = propStateAt(P, t); if (s.kind === 'held' && !s.hidden && s.actor === A) out[s.hand] = P } return out }
  function propStateAt(P, t) {
    let cur = P.rest ? { kind: 'rest', at: P.rest.p, yaw: P.rest.yaw, hidden: P.rest.hidden } : { kind: 'rest', at: [0, -50, 0], yaw: 0, hidden: true }, prev = null
    for (const e of P.timeline) { if (e.t > t) break; if (e.kind === 'vis') { cur = { ...cur, hidden: e.hidden }; continue } prev = cur; cur = e.kind === 'bite' ? { ...cur, bite: e } : { ...e, bite: cur.bite, hidden: false, prev } }   // picking up, putting down or a fall shows it again
    return cur
  }

  // ================================================================ apply: pose everything for time t
  const _v = new T.Vector3(), _q = new T.Quaternion(), _m = new T.Matrix4()
  function apply(d, t) {
    compile()
    // vehicles
    for (const V of vehicles) {
      const s = vehicleStateAt(V, t), o = V.obj
      o.visible = s.vis; o.position.set(s.x, s.y ?? 0, s.z); o.rotation.set(0, s.yaw, 0)
      if (s.wheel != null) for (const w of ['wheel-fl', 'wheel-fr', 'wheel-rl', 'wheel-rr']) o.userData.part?.(w, (s.wheel / 1.1) * (180 / Math.PI))
      let k = 0; for (const e of V.door) { const u = (t - e.t) / e.dur; if (u > 0 && u < 1) k = Math.max(k, win(u, 0, 0.25, 0.65, 0.95)) }
      o.userData.door?.(k)
    }
    for (const Dd of doors) { let k = 0; for (const e of Dd.events) if (t >= e.t) k = e.to === 1 ? ease3((t - e.t) / e.dur) : 1 - ease3((t - e.t) / e.dur); Dd.obj.rotation[Dd.axis] = Dd.base + Dd.open * k }
    // actors: body first (everyone), then hands (IK may aim at someone else's body), then props
    for (const A of actors) poseBody(A, t)
    const heads = new Map(actors.filter((A) => A.c.root.visible).map((A) => [A, A.c.parts.head.getWorldPosition(new T.Vector3())]))
    for (const A of actors) if (A.c.root.visible) poseAttention(A, t, heads)
    for (const A of actors) if (A.c.root.visible) poseHands(A, t, d)
    for (const P of props) placeProp(P, t)
  }

  function poseBody(A, t) {
    const c = A.c, s = stateAt(A, t, true), sc = c.root.scale.x
    c.root.visible = !!s.vis; if (!s.vis) { c.root.position.set(0, -500, 0); c.root.rotation.set(0, 0, 0); return }   // hidden: a fixed state, so draw order never shows
    c.staged = true; c.sitting = false; c.walking = false; c.riding = false; c.touching = false; c.airborne = false
    let x = s.x, z = s.z, y = groundY(x, z), yaw = s.yaw
    if (s.mode === 'ride' && s.car) { const vs = vehicleStateAt(s.car, t), w = carLocal(s.car, vs, [s.seat[0] * s.car.obj.scale.x, 0, s.seat[2] * s.car.obj.scale.x]); x = w[0]; z = w[2]; yaw = vs.yaw; y = (vs.y ?? 0) + CAR_SEAT * s.car.obj.scale.x - RIG.sitDrop * sc; c.riding = true }
    c.root.position.set(x, y, z); c.root.rotation.set(0, yaw, 0)
    c.pose({ legL: [0, 0], legR: [0, 0], kneeL: 0, kneeR: 0, elbowL: 4, elbowR: 4, torso: [0, 0, 0], head: [0, 0, 0] })
    // breathing and a little weight shift: deterministic in t
    const sd = c.seed ?? 1, br = Math.sin(t * 1.7 + sd)
    c.pose({ armL: [br * 1.4, 3], armR: [-br * 1.4, 3], head: [Math.sin(t * 0.9 + sd) * 1.2, Math.sin(t * 0.53 + sd * 2) * 3, 0], torso: [br * 0.8, br * 1.15, Math.sin(t * 1.1 + sd) * 0.95] })
    if (s.motion) {
      const { steps, t0 } = s.motion, u = t - t0, q = s.sample
      const f = q ? smooth(q.v / 1.35) : 0, run = q?.run ?? 0
      const { dist = 0 } = q ?? {}
      const phase = Math.PI * dist / (steps.stride || sc)
      const swing = (steps.firstSide === 'L' ? -1 : 1) * Math.sin(phase + 0.3) * (23 + 23 * run)
      const pulse = (age) => Math.sin(Math.PI * smooth(age / 0.34))
      const turn = Math.sin((u / steps.duration) * Math.PI * 2) * (1 - f)
      blendPose(c, {
        armL: [swing, 3 + run * 3], armR: [-swing, 3 + run * 3],
        elbowL: 9 + 25 * run + 7 * Math.max(0, Math.sin(phase)), elbowR: 9 + 25 * run + 7 * Math.max(0, -Math.sin(phase)),
        torso: [2 + 8 * run, -4 * Math.sin(phase), 2 * Math.cos(phase)],
        head: [-2 - 4 * run, 2 * Math.sin(phase - 0.4), -1.5 * Math.cos(phase - 0.4)],
      }, f)
      c.joints.body.rotation.x += D(pulse(u) * 3 - pulse(steps.duration - u) * 2)
      c.joints.body.rotation.z += D(turn * 2.8)
      const feet = feetAt(steps, u)
      c.plantFeet(feet, f * (0.045 + 0.035 * Math.cos(phase * 2)))
      c.walking = (q?.v ?? 0) > 0.62
    } else if (s.mode === 'walk') {
      c.walk(s.phase ?? 0, s.amp ?? 0, s.run ?? 0); c.walking = (s.amp ?? 0) > 1
      if (s.turn) c.pose({ legL: [s.turn * 10, 0], legR: [-s.turn * 10, 0] })
    } else if (s.mode === 'sit' || s.mode === 'ride') {
      const k = s.mode === 'ride' ? 1 : s.sitK ?? 1
      if (s.mode === 'sit') c.root.position.y = y + ((s.seatY ?? RIG.seatHeight) - RIG.sitDrop * sc - y) * k
      const lean = s.seatLean ?? Math.sin(Math.PI * k)
      blendPose(c, { armL: [11, 6], armR: [8, 6], elbowL: 15, elbowR: 12 }, 0.48 * k + 0.36 * lean)
      if (s.mode === 'sit' && s.seatFeet && c.plantFeet) c.plantFeet(s.seatFeet, 0)
      else c.pose({ legL: [90 * k, 4 * k], legR: [90 * k, 4 * k], kneeL: 82 * k, kneeR: 82 * k })
      c.joints.body.rotation.x += D(23 * lean)
      c.touching = true; c.airborne = k > 0.02; if (k > 0.98) c.sitting = true
    }
    // hands holding something carry it in front (unless an action moves that arm)
    const held = heldAt(A, t)
    for (const h of ['L', 'R']) if (held[h]) { const two = held[h].spec.hands === 2; c.pose({ ['arm' + h]: [two ? 58 : 48, two ? -6 : 6], ['elbow' + h]: two ? 50 : 58 }); if (two) c.pose({ ['arm' + (h === 'L' ? 'R' : 'L')]: [58, -6], ['elbow' + (h === 'L' ? 'R' : 'L')]: 50 }) }
  }

  function poseAttention(A, t, heads) {
    const c = A.c, { x, z } = c.root.position, yaw = c.root.rotation.y, sc = c.root.scale.x
    for (const g of A.gestures) { const u = (t - g.t) / g.dur; if (u > 0 && u < 1) gesturePose(c, g, u, t) }
    applyFace(A, t)
    const looks = [...A.looks, ...A.attention]
    let remaining = 1
    for (const l of looks) if (remaining > 0 && t >= l.t && t <= l.t1) {
      const k = cl(smooth((t - l.t) / 0.3) * (l.t1 < Infinity ? smooth((l.t1 - t) / 0.3) : 1) * l.amt) * remaining
      const p = heads.get(l.target) ?? targetPoint(l.target, t); if (!p) continue
      remaining -= k
      let yw = Math.atan2(p.x - x, p.z - z) - yaw; yw = wrap(yw)
      const deg = Math.max(-80, Math.min(80, (yw * 180) / Math.PI)), head = Math.max(-50, Math.min(50, deg)), hy = c.parts.head ? 4.45 * sc + c.root.position.y : 4.45, pitch = Math.max(-25, Math.min(25, (-Math.atan2(p.y - hy, Math.hypot(p.x - x, p.z - z)) * 180) / Math.PI))
      const J = c.joints; J.neck.rotation.y += D(head * k); J.neck.rotation.x += D(pitch * k); J.body.rotation.y += D((deg - head) * k)
    }
  }

  function applyFace(A, t) {
    const c = A.c; let face = A.baseFace, accent = null, blush = false, self = false
    for (const f of A.faces) {
      if (f.t > t + (f.anticipate ?? 0)) break
      if (!f.react) { face = exprOf(f.expr).face; continue }
      const age = t - f.t
      if (age < 0) { face = 'blink'; continue }   // anticipation: a blink before the reaction lands
      if (age <= f.hold || !f.back) { const ex = exprOf(f.expr); face = ex.face; blush = !!ex.blush; self = !!ex.self; if (ex.accent) accent = { pose: ex.accent, age, release: f.back ? smooth((f.hold - age) / 0.32) : 1 } }
    }
    // a blink every few seconds on calm faces (deterministic per person)
    const sd = (c.seed ?? 7) % 97, period = 3.1 + (sd % 13) * 0.17, ph = ((t + sd * 0.37) % period)
    if (ph < 0.11 && ['neutral', 'smile'].includes(face)) face = 'blink'
    c.setFace(face); if (c.setFaceOpts && (c._blush ?? false) !== blush) { c.setFaceOpts({ blush }); c._blush = blush }
    if (self) c.allowSelf = true
    if (accent) {
      const { pose, age, release } = accent
      const { head, torso, armL, armR, elbowL, elbowR } = pose
      addPose(c, { head }, back(age / 0.19) * release)
      addPose(c, { torso }, back((age - 0.045) / 0.25) * release)
      addPose(c, { armL, elbowL }, back((age - 0.085) / 0.27) * release)
      addPose(c, { armR, elbowR }, back((age - 0.135) / 0.3) * release)
    }
  }
  function addPose(c, p, k) {
    const J = c.joints, add = (g, a, sx = 1) => { if (!a) return; g.rotation.x += -D(a[0] ?? 0) * k; g.rotation.z += D((a[1] ?? 0) * sx) * k }
    add(J.sh.L, p.armL); add(J.sh.R, p.armR, -1)
    for (const s of ['L', 'R']) { const e = p['elbow' + s]; if (e != null) { J.elbow[s].rotation.x += -D(Array.isArray(e) ? e[0] : e) * k; if (Array.isArray(e)) J.elbow[s].rotation.y += D(e[1] * (s === 'R' ? -1 : 1)) * k } }
    if (p.head) { J.neck.rotation.x += D(p.head[0]) * k; J.neck.rotation.y += D(p.head[1]) * k; J.neck.rotation.z += D(p.head[2]) * k }
    if (p.torso) { J.body.rotation.x += D(p.torso[0]) * k; J.body.rotation.y += D(p.torso[1]) * k; J.body.rotation.z += D(p.torso[2]) * k }
    c.pose({})
  }
  const CROSS = -78   // how far folded arms swing across the chest (degrees)
  const GEST = {
    wave: (u, t) => ({ armR: [160, 20 + 18 * Math.sin(t * 11)], elbowR: 20 }),
    shrug: () => ({ armL: [24, 34], armR: [24, 34], elbowL: 70, elbowR: 70, head: [0, 0, 8], torso: [-3, 0, 0] }),
    clap: (u, t) => { const k = Math.abs(Math.sin(t * 10)); return { armL: [75, -12 + 18 * k], armR: [75, -12 + 18 * k], elbowL: 40, elbowR: 40 } },
    thumbsUp: () => ({ armR: [80, 8], elbowR: 70 }),
    facepalm: () => ({ armR: [128, -28], elbowR: 115, head: [12, 0, 0] }),
    cheer: (u, t) => ({ armL: [165, 16 + 8 * Math.sin(t * 9)], armR: [165, 16 + 8 * Math.sin(t * 9 + 1)], elbowL: 10, elbowR: 10, head: [-10, 0, 0] }),
    armsCrossed: () => ({ armL: [34, -18], elbowL: [78, -42], armR: [34, -18], elbowR: [78, -42] }),
    crossed: () => ({ armL: [72, 0, CROSS], elbowL: 4, armR: [62, 0, CROSS], elbowR: 4 }),   // R6-style arms folded across the chest
    nod: (u, t) => ({ head: [10 * Math.abs(Math.sin(t * 7)), 0, 0] }),
    headShake: (u, t) => ({ head: [0, 16 * Math.sin(t * 9), 0] }),
    hoot: () => ({ armR: [150, 30], elbowR: 30 }),
    stretch: () => ({ armL: [170, 20], armR: [170, 20], torso: [-8, 0, 0] }),
    writing: (u, t) => ({ armR: [62, 4 + 3 * Math.sin(t * 14)], elbowR: 70, armL: [55, -8], elbowL: 60, head: [18, 0, 0] }),
    relaxArm: (u, t, side) => ({ ['arm' + side]: [9, 4], ['elbow' + side]: 14 }),
  }
  function gesturePose(c, g, u, t) {
    const k = win(u, 0, 0.18, 0.8, 1)
    if (g.kind === 'point') { const p = targetPoint(g.target, t); if (p) { c.root.updateMatrixWorld(true); solveArm(c, g.side, p, k, { straight: true }) } return }
    const f = GEST[g.kind]; if (!f) throw new Error(`stage: unknown gesture "${g.kind}" (${Object.keys(GEST).join(', ')}, point)`)
    const p = f(u, t, g.side); if (['clap', 'armsCrossed', 'crossed', 'facepalm'].includes(g.kind)) c.allowSelf = true
    blendPose(c, p, k)
  }
  /** Blend absolute joint angles over what is posed now (degrees, the pose() format), by weight k. */
  const blendJoint = (joint, x, y, z, k) => {
    _q.setFromEuler(_euler.set(D(x), D(y), D(z), joint.rotation.order))
    joint.quaternion.slerp(_q, k)
  }
  const _euler = new T.Euler()
  function blendPose(c, p, k) {
    const J = c.joints
    const arm = (g, a, sx) => { if (a) blendJoint(g, -(a[0] ?? 0), (a[2] ?? 0) * sx, (a[1] ?? 0) * sx, k) }
    arm(J.sh.L, p.armL, 1); arm(J.sh.R, p.armR, -1)
    for (const s of ['L', 'R']) { const e = p['elbow' + s]; if (e != null) blendJoint(J.elbow[s], -(e[0] ?? e), (e[1] ?? 0) * (s === 'R' ? -1 : 1), 0, k) }
    if (p.head) blendJoint(J.neck, ...p.head, k)
    if (p.torso) blendJoint(J.body, ...p.torso, k)
    c.pose({})
  }
  function targetPoint(target, t) {
    if (!target) return null
    if (target === 'camera') return env.camera?.position.clone() ?? null
    if (target.c) { const q = target.c.root; if (!q.visible) { const s = target.stateAt(t); return new T.Vector3(s.x, 4.4, s.z) } return target.c.parts.head.getWorldPosition(new T.Vector3()) }
    if (target.obj) return target.obj.getWorldPosition(new T.Vector3())
    if (target.isObject3D) return target.getWorldPosition(new T.Vector3())
    if (Array.isArray(target)) return new T.Vector3(target[0], target.length === 3 ? target[1] : 4.2, target[target.length - 1])
    return null
  }

  // ---------------------------------------------------------------- hands: two-bone IK toward a point
  function poseHands(A, t, d) {
    const c = A.c
    c.root.updateMatrixWorld(true)
    for (const r of A.ik) {
      if (t < r.t0 || t > r.t1) continue
      const w = r.w(t); if (w <= 0.001) continue
      if (r.lean) { const J = c.joints; J.body.rotation.x += D(30 * r.lean) * w; c.pose({ kneeL: 25 * r.lean * w, kneeR: 25 * r.lean * w }); c.root.updateMatrixWorld(true) }
      if (r.look) { c.joints.neck.rotation.x += D(r.look) * w }
      const p = r.target(t); if (!p) continue
      if (r.precise) fitGrip(c, r.hand, p, w)
      else solveArm(c, r.hand, p, w)
      if (r.chew && w > 0.85 && d) { c.talking = true; c.speak({ open: 0.25 + 0.3 * Math.abs(Math.sin(t * 16)), wide: 0.3, round: 0.2 }) }
    }
    for (const l of A.talks) if (t >= l.t && t <= l.t1 && d) d.talk(c)
  }
  // Match a contact to the actual curved limb rather than its two-bone approximation.
  function fitGrip(c, hand, target, weight) {
    const j = c.joints, sign = hand === 'R' ? -1 : 1, deg = 180 / Math.PI
    const sh = j.sh[hand].rotation
    const base = [-sh.x * deg, sh.z * deg * sign, -j.elbow[hand].rotation.x * deg, sh.y * deg * sign]
    const point = new T.Vector3(), socket = c.sockets['hand' + hand]
    const arm = (a) => c.pose({ ['arm' + hand]: [a[0], a[1], a[3]], ['elbow' + hand]: a[2] })
    const error = (a) => { arm(a); return socket.getWorldPosition(point).distanceToSquared(target) }
    let angles = [74, 0, 38, 0], best = error(angles)
    for (const step of [28, 12, 5, 2]) {
      for (let sweep = 0; sweep < 2; sweep++) for (let axis = 0; axis < 4; axis++) {
        const before = angles
        for (const sign of [-1, 1]) {
          const candidate = before.slice()
          candidate[axis] += sign * step
          if (candidate[2] < 4 || candidate[2] > 125) continue
          const score = error(candidate)
          if (score < best) { best = score; angles = candidate }
        }
      }
    }
    arm(angles.map((a, i) => base[i] + (a - base[i]) * weight))
    c.allowSelf = true
  }
  /** Aim the arm so its grip reaches world point P (two bones: upper 0.5, forearm to grip 1.0), blended by w over the pose. */
  function solveArm(c, side, P, w, { straight = false } = {}) {
    const J = c.joints, sh = J.sh[side], body = J.body
    body.updateMatrixWorld(true)
    const local = body.worldToLocal(P.clone()).sub(sh.position), sc = 1   // body space already includes the root scale
    const L1 = 0.5, L2 = 1.0
    let dlen = local.length(); if (straight) local.multiplyScalar((L1 + L2 - 0.01) / (dlen || 1))
    dlen = Math.max(Math.abs(L2 - L1) + 0.02, Math.min(L1 + L2 - 0.005, local.length()))
    const cosB = (L1 * L1 + L2 * L2 - dlen * dlen) / (2 * L1 * L2), beta = Math.PI - Math.acos(cl(cosB, -1, 1))
    const gy = -(L1 + L2 * Math.cos(beta)), gz = L2 * Math.sin(beta)
    const dir = local.clone().normalize().multiplyScalar(dlen)
    const sphi = cl(-dir.x / gy, -1, 1), phi = Math.asin(sphi), a = gy * Math.cos(phi)
    const theta = Math.atan2(dir.z, dir.y) - Math.atan2(gz, a)
    const pitchDeg = (-theta * 180) / Math.PI, rollDeg = (phi * 180) / Math.PI * (side === 'R' ? -1 : 1), elb = (beta * 180) / Math.PI
    blendJoint(sh, -pitchDeg, 0, rollDeg * (side === 'R' ? -1 : 1), w)
    blendJoint(J.elbow[side], -elb, 0, 0, w)
    c.pose({}); c.allowSelf = true
    void sc
  }

  // ---------------------------------------------------------------- props
  function gripMatrix(P, A, hand) {
    const worn = hand === 'head' || hand === 'back' || hand === 'torso'
    const sock = A.c.sockets?.[worn ? hand : 'hand' + hand]; if (!sock) return null
    sock.updateWorldMatrix(true, false)
    if (worn) { const w = P.spec.wear ?? { pos: [0, 0.62, 0], rot: [0, 0, 0] }; return sock.matrixWorld.clone().multiply(new T.Matrix4().compose(new T.Vector3(...w.pos), new T.Quaternion().setFromEuler(new T.Euler(D(w.rot[0]), D(w.rot[1]), D(w.rot[2]))), new T.Vector3(1, 1, 1))) }
    if (P.spec.upright) {
      const p = new T.Vector3().setFromMatrixPosition(sock.matrixWorld)
      return new T.Matrix4().makeTranslation(p.x, p.y - P.spec.gripY, p.z)
    }
    const g = P.spec.grip ?? { pos: [0, 0, 0], rot: [0, 0, 0] }
    const off = new T.Matrix4().compose(new T.Vector3(...g.pos), new T.Quaternion().setFromEuler(new T.Euler(D(g.rot[0]), D(g.rot[1]), D(g.rot[2]))), new T.Vector3(1, 1, 1))
    // the prop's own origin is at its bottom centre; centre it on the grip
    const h = P.spec.gripY ?? (P.spec.size?.[1] ?? 0.3) / 2, centre = new T.Matrix4().makeTranslation(0, -h, 0)   // gripY: how far up from its foot the hand holds it (a flag pole low down)
    return sock.matrixWorld.clone().multiply(off).multiply(centre)
  }
  function restMatrix(at, yaw) { return new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(0, yaw ?? 0, 0)), new T.Vector3(1, 1, 1)) }
  function placeProp(P, t) {
    const o = P.obj, s = propStateAt(P, t)
    let M = null, holder = null
    o.userData.flying = false
    if (s.kind === 'fall') {
      const u = cl((t - s.t) / s.dur), from = s.from.actor.c.root.visible ? gripMatrix(P, s.from.actor, s.from.hand) : null, end = restMatrix(s.at, s.yaw)
      if (u >= 1 || !from) M = end
      else {   // a ballistic arc: up a little, down onto the ground, turning over once
        const p0 = new T.Vector3(), q0 = new T.Quaternion(), sc = new T.Vector3(); from.decompose(p0, q0, sc)
        const p1 = new T.Vector3(...s.at), x = p0.x + (p1.x - p0.x) * u, z = p0.z + (p1.z - p0.z) * u, y = p0.y + (p1.y - p0.y) * u + 1.2 * Math.sin(Math.PI * u) * (1 - u * 0.3)
        const q1 = new T.Quaternion().setFromEuler(new T.Euler(0, s.yaw, 0)), q = q0.clone().slerp(q1, smooth(u)).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI * 2 * smooth(u)))
        M = new T.Matrix4().compose(new T.Vector3(x, y, z), q, new T.Vector3(1, 1, 1)); o.userData.flying = true
      }
    } else if (s.kind === 'held') {
      if (!s.actor.c.root.visible) { o.visible = false; return }
      M = gripMatrix(P, s.actor, s.hand); holder = s.actor
      if (s.blend && t - s.t < s.blend && s.prev) {   // ease from where it was (a surface, or the giver's hand) into this hand
        const k = smooth((t - s.t) / s.blend), from = s.prev.kind === 'held' ? (s.prev.actor.c.root.visible ? gripMatrix(P, s.prev.actor, s.prev.hand) : null) : restMatrix(s.prev.at, s.prev.yaw)
        if (from && M) M = blendM(from, M, k)
      }
    } else {
      M = restMatrix(s.at, s.yaw)
      if (s.blend && t - s.t < s.blend && s.prev?.kind === 'held' && s.prev.actor.c.root.visible) { const from = gripMatrix(P, s.prev.actor, s.prev.hand); if (from) M = blendM(from, M, smooth((t - s.t) / s.blend)) }
    }
    if (o.parent !== scene) scene.attach(o)
    o.visible = !s.hidden   // P.hide(t) hides it even in a hand (taken out of shot at a cut)
    M.decompose(o.position, o.quaternion, o.scale)
    if (P.scale != null) o.scale.setScalar(P.scale)   // opt-in: a prop keeps its own world size in any hand (minis' boxes)
    o.userData.heldBy = holder ? holder.c.name : null; o.userData.heldHand = holder ? s.hand : null
    // eating: bites taken so far
    if (s.bite && o.userData.bite) { const b = s.bite, u = cl((t - b.t) / b.dur), n = Math.floor(u * b.bites + 0.35); o.userData.bite(Math.min(1, n / Math.max(1, b.bites))) }
    else if (o.userData.bite) o.userData.bite(0)
  }
  function blendM(a, b, k) { const pa = new T.Vector3(), qa = new T.Quaternion(), sa = new T.Vector3(), pb = new T.Vector3(), qb = new T.Quaternion(), sb = new T.Vector3(); a.decompose(pa, qa, sa); b.decompose(pb, qb, sb); return new T.Matrix4().compose(pa.lerp(pb, k), qa.slerp(qb, k), sa.lerp(sb, k)) }

  // ---------------------------------------------------------------- the public face
  const S = {
    when, groundY, log, mechanics,
    actor: (c, o) => decorate(_actor(c, o)),
    prop, vehicle, door, parkSpot,
    apply,
    /** Everyone's and everything's state at t (for cameras that follow someone before apply, and for tests). */
    stateAt: (A, t) => { compile(); return stateAt(A, t) },
    propAt: (P, t) => { compile(); return propStateAt(P, t) },
    compile: () => { compiled = false; compile(); return S },
    actors, props, vehicles,
  }
  scene.userData.stage = S
  return S
}

function shown(o) { for (let p = o; p; p = p.parent) if (p.visible === false) return false; return true }
function inside(o, key, obj) { for (let p = o; p; p = p.parent) { if (obj ? p === obj : p.userData[key]) return true } return false }
