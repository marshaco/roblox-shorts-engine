// Smart collision check: blocks accidental mesh clipping while respecting deliberate story contacts
// (c.allowSelf for crying wipe/crossed arms, c.deformed for pancake/stretch gags, c.contactWith for hand-holding/ear-pull).
import { OBB } from 'three/addons/math/OBB.js'
import { T } from './core.js'

const _a = new OBB(), _b = new OBB()
function obb(mesh, shrink, out) {
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()   // body parts never change shape: compute once
  const b = mesh.geometry.boundingBox.clone(); b.expandByScalar(-shrink)
  out.fromBox3(b); out.applyMatrix4(mesh.matrixWorld); return out
}
const hit = (m1, m2, shrink) => m1 && m2 && obb(m1, shrink, _a).intersectsOBB(obb(m2, shrink, _b))
const SELF = [['armL', 'torso'], ['armR', 'torso'], ['forearmL', 'torso'], ['forearmR', 'torso'], ['legL', 'legR'], ['armL', 'legL'], ['armR', 'legR']]
const BODY = ['torso', 'head', 'armL', 'armR', 'forearmL', 'forearmR', 'legL', 'legR']

export function collisions(chars, floorY) {
  const out = [], vis = chars.filter((c) => c.root.visible)
  for (const c of vis) {
    c.root.updateMatrixWorld(true); const P = c.parts
    if (!c.allowSelf && !c.deformed) {
      for (const [a, b] of SELF) if (hit(P[a], P[b], 0.04)) out.push(`${c.name}: ${a} in ${b}`)
    }
    if (!c.deformed) {
      let low = Infinity   // floating means both feet off the floor: a raised foot mid-stride is walking, not floating
      for (const s of ['soleL', 'soleR']) {
        if (!P[s]) continue
        const y = new T.Box3().setFromObject(P[s]).min.y; low = Math.min(low, y)
        if (y < floorY - 0.08) out.push(`${c.name}: ${s} under the floor`)
      }
      if (c.standing && !c.airborne && low < Infinity && low > floorY + 0.35) out.push(`${c.name}: floating above the floor`)
    }
  }
  for (let i = 0; i < vis.length; i++) {
    for (let j = i + 1; j < vis.length; j++) {
      const A = vis[i], B = vis[j]
      { const pa = A.root.position, pb = B.root.position, reach = 6 * Math.max(A.root.scale.x, B.root.scale.x); if (Math.abs(pa.x - pb.x) > reach || Math.abs(pa.z - pb.z) > reach || Math.abs(pa.y - pb.y) > reach) continue }   // too far apart to touch
      if (A.contactWith?.has(B.name) || B.contactWith?.has(A.name) || A.deformed || B.deformed) continue
      for (const pa of BODY) for (const pb of BODY) {
        if (hit(A.parts[pa], B.parts[pb], 0.03)) { out.push(`${A.name}: ${pa} in ${B.name}`); break }
      }
    }
  }
  const allowed = new Set(vis.flatMap((c) => c.allow ?? []))
  return [...new Set(out)].filter((s) => !allowed.has(s))
}

export function report(chars, floorY) {
  const issues = collisions(chars, floorY)
  window.FK_ISSUES = issues
  for (const c of chars) c.allow = []
  return issues
}

export function banner(ctx, W, issues) {
  if (!window.FK_STILLS || !issues?.length) return
  ctx.save(); ctx.fillStyle = 'rgba(200,0,0,0.85)'; ctx.fillRect(0, 0, W, 40 + 34 * issues.length)
  ctx.fillStyle = '#fff'; ctx.font = 'bold 30px Arial'
  issues.forEach((s, i) => ctx.fillText('CLIP: ' + s, 20, 44 + i * 34))
  ctx.restore()
}
