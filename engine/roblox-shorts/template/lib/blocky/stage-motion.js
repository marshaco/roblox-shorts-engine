// Foot contacts are authored in world space at compile time. Between steps the
// contact stays fixed, so drawing a frame in isolation gives the same stance.
import { T, cl, ease } from './core.js'
const mix = (a, b, u) => a + (b - a) * u
const distance = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1])

export function roundCorners(points, radius, clear) {
  const out = [points[0]]
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1], b = points[i], c = points[i + 1]
    const ab = distance(a, b), bc = distance(b, c)
    let trim = Math.min(radius, ab * 0.44, bc * 0.44), arc = [b]
    while (trim >= 0.15) {
      const curve = new T.QuadraticBezierCurve(
        new T.Vector2(mix(b[0], a[0], trim / ab), mix(b[1], a[1], trim / ab)),
        new T.Vector2(...b),
        new T.Vector2(mix(b[0], c[0], trim / bc), mix(b[1], c[1], trim / bc)),
      ).getPoints(12).map((p) => p.toArray())
      if (curve.every(clear)) { arc = curve; break }
      trim /= 2
    }
    out.push(...arc)
  }
  out.push(points.at(-1))
  return out
}

export function compileSteps(trajectory, actor, ground) {
  const start = trajectory[0], end = trajectory.at(-1), scale = actor.root.scale.x
  const maxRun = trajectory.reduce((max, p) => Math.max(max, p.run ?? 0), 0)
  const count = end.dist > 0.01 ? 1 + Math.max(1, Math.ceil(end.dist / (scale * mix(0.92, 1.22, maxRun)))) : 0
  const hips = actor.joints.hip
  const point = (p, side, width = 1) => {
    const offset = hips[side].position.x * scale * width
    const x = p.x + Math.cos(p.yaw) * offset
    const z = p.z - Math.sin(p.yaw) * offset
    return [x, ground(x, z), z]
  }
  const tracks = { L: [], R: [] }, rest = { L: point(start, 'L'), R: point(start, 'R') }
  const add = (side, t0, t1, target, lift, width) => {
    const track = tracks[side]
    track.push({ t0, t1, from: track.at(-1)?.to ?? rest[side], to: point(target, side, width), lift: lift * scale })
  }
  let side = Math.abs(actor.seed ?? 0) % 2 < 1 ? 'L' : 'R'
  const firstSide = side
  const step = (a, b, p, lift, width) => {
    add(side, a, b, p, lift, width)
    side = side === 'L' ? 'R' : 'L'
  }
  const moveStart = trajectory.findIndex((p) => p.dist > 1e-6) - 1
  const moveEnd = count ? trajectory.findIndex((p) => p.dist >= end.dist - 1e-6) : -1
  // Two small repositioning steps keep turns from swivelling on both feet.
  const turn = (a, b) => {
    if (b.t - a.t < 0.12) return
    const yaw = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw))
    const pairs = Math.max(1, Math.ceil(Math.abs(yaw) / (Math.PI / 3)))
    for (let i = 0; i < pairs; i++) {
      const endYaw = { ...b, yaw: a.yaw + yaw * (i + 1) / pairs }
      const width = i === pairs - 1 ? 1 : 1.18
      step(mix(a.t, b.t, i / pairs), mix(a.t, b.t, (i + 0.5) / pairs), endYaw, 0.15, width)
      step(mix(a.t, b.t, (i + 0.5) / pairs), mix(a.t, b.t, (i + 1) / pairs), endYaw, 0.15, width)
    }
  }
  if (!count) turn(start, end)
  else {
    turn(start, trajectory[moveStart])
    let cursor = moveStart
    const atDistance = (dist) => {
      while (cursor + 1 < moveEnd && trajectory[cursor + 1].dist < dist) cursor++
      const a = trajectory[cursor], b = trajectory[cursor + 1]
      const u = cl((dist - a.dist) / (b.dist - a.dist))
      const dy = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw))
      return { t: mix(a.t, b.t, u), x: mix(a.x, b.x, u), z: mix(a.z, b.z, u), yaw: a.yaw + dy * u }
    }
    const length = end.dist / (count - 1)
    let last = trajectory[moveStart].t
    for (let i = 1; i <= count; i++) {
      const d = Math.min(end.dist, (i - 0.5) * length)
      const land = atDistance(d)
      const final = i >= count - 1
      const target = final ? trajectory[moveEnd] : atDistance(d + 0.32 * length)
      const turnAngle = Math.abs(Math.atan2(Math.sin(target.yaw - land.yaw), Math.cos(target.yaw - land.yaw)))
      const width = final ? 1 : 1.14 + 0.24 * cl(turnAngle / 0.22)
      step(last, land.t, target, Math.min(1, length / scale) * mix(0.19, 0.34, maxRun), width)
      last = land.t
    }
    turn(trajectory[moveEnd], end)
  }
  return { tracks, rest, duration: end.t, stride: count ? end.dist / (count - 1) : 0, firstSide }
}

export function feetAt(steps, time) {
  return ['L', 'R'].map((side) => {
    const track = steps.tracks[side]
    let lo = 0, hi = track.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (track[mid].t1 < time) lo = mid + 1
      else hi = mid
    }
    const step = track[lo]
    if (!step) return [...(track.at(-1)?.to ?? steps.rest[side])]
    const u = cl((time - step.t0) / (step.t1 - step.t0)), k = ease(u)
    const p = step.from.map((v, i) => mix(v, step.to[i], k))
    p[1] += step.lift * Math.sin(Math.PI * u) ** 2
    return p
  })
}
