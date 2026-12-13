// Terrain integrity: buildings own their ground. Every structure is a footprint (a world-space box); hills, trees and other
// decorative ground features are moved, shrunk or dropped so they never pass through a footprint plus its clearance.
// The correction is automatic because it is unambiguous (decoration only), and every change is logged in
// root.userData.corrections so the validator report can list it.
//
//   resolveTerrain(root, { clear = 4 })   call once after a world or a hand-built place is assembled (world() and
//                                          stage() do it for you)
//   structures(root)                       [{ o, box }] world boxes of everything tagged userData.building
//   hillGround(h)                          { x, z, r } the circle where a hill meets the ground (y = 0)
//
// Tagging: house()/home() set userData.building; backdrop()/meadow() hills set userData.hill. A hand-built place marks
// its own: g.userData.building = true on each block that is a building.
import { T } from './core.js'

export function structures(root) {
  root.updateMatrixWorld(true)
  const out = []
  root.traverse((o) => {
    if (!o.userData.building || !visibleChain(o)) return
    const box = new T.Box3().setFromObject(o)
    if (isFinite(box.min.x)) out.push({ o, box })
  })
  return out
}

/** The circle where a (squashed sphere) hill meets the ground plane y = 0, in world space. */
export function hillGround(h) {
  h.updateMatrixWorld(true)
  const rad = h.geometry.parameters.radius, e = h.matrixWorld.elements
  const sx = Math.hypot(e[0], e[1], e[2]) * rad, sy = Math.hypot(e[4], e[5], e[6]) * rad, p = new T.Vector3().setFromMatrixPosition(h.matrixWorld)
  const k = (0 - p.y) / sy, r = Math.abs(k) >= 1 ? 0 : sx * Math.sqrt(1 - k * k)
  return { x: p.x, z: p.z, r, top: p.y + sy }
}

const distToBox = (x, z, b) => Math.hypot(Math.max(b.min.x - x, 0, x - b.max.x), Math.max(b.min.z - z, 0, z - b.max.z))
function visibleChain(o) { for (let p = o; p; p = p.parent) if (p.visible === false) return false; return true }

export function resolveTerrain(root, { clear = 4, log = true } = {}) {
  const S = structures(root), fixes = (root.userData.corrections ??= [])
  if (!S.length) return fixes
  const hills = []; root.traverse((o) => { if (o.userData.hill && o.isMesh && o.visible) hills.push(o) })
  for (const h of hills) {
    for (let pass = 0; pass < 6; pass++) {
      const g = hillGround(h); let worst = null, gap = Infinity
      for (const s of S) { const d = distToBox(g.x, g.z, s.box) - clear; if (d < g.r && d < gap) { gap = d; worst = s } }
      if (!worst) break
      const need = g.r - gap
      if (pass === 0 && gap > g.r * 0.6) {   // a small overlap: shrink the hill in place (it keeps its shape)
        const f = gap / g.r; h.scale.multiplyScalar(f * 0.98); h.updateMatrixWorld(true)
        if (log) fixes.push({ kind: 'terrain', what: 'hill shrunk', at: [g.x, g.z], by: +(1 - f).toFixed(2), why: 'it reached into a building footprint' })
        continue
      }
      // a large overlap: slide the hill straight away from the building it hits
      const c = worst.box.getCenter(new T.Vector3()), dx = g.x - c.x, dz = g.z - c.z, L = Math.hypot(dx, dz) || 1
      h.position.x += (dx / L) * (need + 0.5); h.position.z += (dz / L) * (need + 0.5); h.updateMatrixWorld(true)
      if (log) fixes.push({ kind: 'terrain', what: 'hill moved', at: [g.x, g.z], by: +(need + 0.5).toFixed(1), why: 'it passed through a building' })
      if (pass === 5) { h.visible = false; h.userData.removed = true; if (log) fixes.push({ kind: 'terrain', what: 'hill removed', at: [g.x, g.z], why: 'no free ground for it' }) }
    }
  }
  // trees and bushes standing inside a building
  const v = new T.Vector3()
  root.traverse((o) => {
    if (!(o.userData.tree || o.userData.photoTree) || !o.visible) return
    o.getWorldPosition(v)
    if (S.some((s) => v.x > s.box.min.x - 0.6 && v.x < s.box.max.x + 0.6 && v.z > s.box.min.z - 0.6 && v.z < s.box.max.z + 0.6 && s.o !== o)) {
      o.visible = false; if (log) fixes.push({ kind: 'terrain', what: 'tree removed', at: [+v.x.toFixed(1), +v.z.toFixed(1)], why: 'it stood inside a building' })
    }
  })
  return fixes
}

/** For the validator: every hill that (still) reaches into a building. Pure measurement, no changes. */
export function terrainClashes(root, clear = 0) {
  const S = structures(root), out = []
  root.traverse((h) => {
    if (!h.userData.hill || !h.isMesh || !visibleChain(h)) return
    const g = hillGround(h)
    for (const s of S) { const d = distToBox(g.x, g.z, s.box); if (d < g.r - clear) { out.push({ hill: h, building: s.o, depth: +(g.r - d).toFixed(2), at: [+g.x.toFixed(1), +g.z.toFixed(1)] }); break } }
  })
  return out
}
