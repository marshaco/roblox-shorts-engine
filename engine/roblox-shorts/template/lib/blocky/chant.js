// Chant sync: one move that everybody on screen does in the same phase, landing on a shouted word ("Huss! Huss! Huss!").
// Studied from the huss trend (videos/reference/Xp984bd1ZyI): the ball hits the floor exactly on each shout, the dribble
// never stops between shouts, so the whole video has one pulse. Pure functions of time.
//   loadChant(/^huss/i)  -> { hits, phase(t), period }   phase is a whole number on every hit (shouted or silent)
//   ball(size)           -> a basketball (T.Group)
//   dribble(c, ball, ph) -> c dribbles between the legs at phase ph (call after d.show(c, ...)); the ball follows
//   beatPose(c, ph)      -> the dance from the trend: four poses, one snapped on each beat
import { T } from './core.js'
const D = (d) => (d * Math.PI) / 180

/** Read the voice timing and build the beat from every word that matches `re`. */
export async function loadChant(re = /^huss/i, { period } = {}) {
  let lines = []; try { lines = (await (await fetch('/voice/timing.json')).json()).lines ?? [] } catch {}
  const bare = (w) => String(w).replace(/[^a-z]/gi, ''), hits = []
  for (const l of lines) for (const w of l.words ?? []) if (re.test(bare(w.word))) hits.push(w.start + 0.03)
  const gaps = hits.slice(1).map((h, i) => h - hits[i]).filter((g) => g < 0.7).sort((a, b) => a - b)
  const P = period ?? (gaps.length ? gaps[Math.floor(gaps.length / 2)] : 0.36)
  // knots: [time, beat number]; silent beats fill the gaps between shouts so the pulse never stops
  const knots = []; let n = 0
  hits.forEach((h, i) => { if (i) n += Math.max(1, Math.round((h - hits[i - 1]) / P)); knots.push([h, n]) })
  const phase = (t) => {
    if (!knots.length) return t / P
    if (t <= knots[0][0]) return knots[0][1] - (knots[0][0] - t) / P
    const last = knots[knots.length - 1]; if (t >= last[0]) return last[1] + (t - last[0]) / P
    let i = 1; while (knots[i][0] < t) i++
    const [t0, n0] = knots[i - 1], [t1, n1] = knots[i]; return n0 + ((t - t0) / (t1 - t0)) * (n1 - n0)
  }
  return { hits, phase, period: P }
}

/** A basketball. size 1 = right for a full-size person. */
export function ball(size = 1) {
  const g = new T.Group(), r = 0.62 * size
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const x = cv.getContext('2d')
  x.fillStyle = '#e8762a'; x.fillRect(0, 0, 256, 128); x.strokeStyle = '#2a1a12'; x.lineWidth = 5
  for (const u of [0, 64, 128, 192, 256]) { x.beginPath(); x.moveTo(u, 0); x.lineTo(u, 128); x.stroke() }
  x.beginPath(); x.moveTo(0, 64); x.lineTo(256, 64); x.stroke()
  const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace
  const m = new T.Mesh(new T.SphereGeometry(r, 24, 16), new T.MeshStandardMaterial({ map: tex, roughness: 0.75 })); m.castShadow = true; g.add(m)
  g.userData.r = r; g.userData.prop = false; return g
}

/**
 * c dribbles between the legs: the ball swings from one hand to the other and hits the floor on every whole phase.
 * Legs apart, a forward lean, the body swaying against the ball, the near hand pushing it down. o.amp: how wide (1).
 */
export function dribble(c, b, ph, o = {}) {
  const s = c.root.scale.x, amp = o.amp ?? 1, w = Math.sin(Math.PI * ph), up = Math.pow(Math.abs(w), 0.75), side = w >= 0 ? 1 : -1
  const push = (k) => [22 + 30 * (1 - up) * k + 14 * up * k, 6]
  c.pose({ legL: [0, 13], legR: [0, 13], armL: side > 0 ? push(1) : [-8, 10], armR: side < 0 ? push(1) : [-8, 10], torso: [12, 0, -5 * w * amp], head: [-8, 0, 3 * w] })
  c.root.position.y += 0.07 * s; c.touching = true   /* legs spread lowers the outer edge of each sole: lift so no foot dips under the floor */
  if (b) { const yaw = c.root.rotation.y, lx = 1.25 * amp * w * s, lz = 0.85 * s, p = c.root.position, r = b.userData.r * (b.scale.x || 1)
    b.visible = true; b.position.set(p.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), p.y + r + 1.75 * s * up, p.z - lx * Math.sin(yaw) + lz * Math.cos(yaw)); b.rotation.x = ph * 2.2; b.rotation.z = w * 0.6 }
  return c
}

/** The dance: arm thrown up, two fist pumps at the chest, a punch out to the side. One pose per beat, snapped. */
export function beatPose(c, ph) {
  const i = ((Math.floor(ph) % 4) + 4) % 4, f = ph - Math.floor(ph), k = Math.min(1, f / 0.3), e = 1 - (1 - k) ** 3, bounce = Math.sin(Math.min(1, f / 0.5) * Math.PI)
  const P = [
    { armR: [172, 8], armL: [30, 30], torso: [-6, 0, -6], head: [-12, 0, 0] },
    { armR: [70, -8], armL: [70, -8], torso: [8, -10, 0], head: [4, 0, 0] },
    { armR: [78, -10], armL: [78, -10], torso: [8, 10, 0], head: [4, 0, 0] },
    { armR: [20, 88], armL: [64, 2], torso: [0, -16, 6], head: [0, 14, 0] },
  ], a = P[(i + 3) % 4], b = P[i], mix = (x, y) => x.map((v, j) => v + (y[j] - v) * e)
  c.pose({ armL: mix(a.armL, b.armL), armR: mix(a.armR, b.armR), torso: mix(a.torso, b.torso), head: mix(a.head, b.head), legL: [0, 8 + 4 * bounce], legR: [0, 8 + 4 * bounce] })
  return c
}
