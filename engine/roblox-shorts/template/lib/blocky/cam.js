// Camera moves as functions of the shot's own clock u (0..1): eased, deterministic, motivated.
//   move(d, u, [pos0, look0, fov0], [pos1, look1, fov1])     push-in, pull-out, truck, crane, tilt, pan, rack between two subjects
//   orbit(d, u, centre, { r, h, a0, a1, fov, lookY })        a slow arc round a subject (angles in degrees, 0 = from +z)
//   track(d, subject, { side, back, h, lookAhead, fov })     ride beside/behind a moving subject (stateAt result)
// Every helper calls d.camFree, so the frame check and the validator see the real camera.
const ease = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u) }
const lerp = (a, b, k) => a + (b - a) * k, lerp3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]
export const shotU = (t, t0, t1) => Math.min(1, Math.max(0, (t - t0) / Math.max(1e-3, t1 - t0)))
export function move(d, u, A, B, { easing = ease } = {}) {
  const k = easing(u); d.camFree(lerp3(A[0], B[0], k), lerp3(A[1], B[1], k), lerp(A[2] ?? 44, B[2] ?? A[2] ?? 44, k))
}
export function orbit(d, u, c, { r = 10, h = 4, a0 = 0, a1 = 30, fov = 44, lookY = 3 } = {}) {
  const a = ((a0 + (a1 - a0) * ease(u)) * Math.PI) / 180
  d.camFree([c[0] + Math.sin(a) * r, h, c[c.length - 1] + Math.cos(a) * r], [c[0], lookY, c[c.length - 1]], fov)
}
export function track(d, q, { side = 6, back = 3, h = 3.6, ahead = 2, lookY = 3, fov = 46 } = {}) {
  const fx = Math.sin(q.yaw), fz = Math.cos(q.yaw), rx = fz, rz = -fx
  d.camFree([q.x + rx * side - fx * back, h, q.z + rz * side - fz * back], [q.x + fx * ahead, lookY, q.z + fz * ahead], fov)
}
export { ease }
