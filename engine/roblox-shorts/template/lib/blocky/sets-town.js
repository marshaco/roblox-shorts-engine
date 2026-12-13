// Town sets with interaction points. Each set is a Group placed at `at` (its floor at y 0) plus anchors the stage uses
// directly: seats people sit on, counter slots props rest on, doors that open, marks where people stand. Every anchor is
// in world space. All sizes follow catalog.js RIG (a person is 5.2 tall, seats 1.6, counters 3.4).
//
//   const k = townSet('kitchen', { at: [600, 0, 0] })
//   S.prop('bread', { on: k.counter.slot(0) }); gramps.walkTo(k.marks.counter); me.sit(k.seats[0])
//
// Kinds: kitchen, shop, park (basketball court, benches), living, station (police station front + desk), bench.
import { T, D } from './core.js'
import { mat, box, sign } from './direct.js'
import { RIG } from './catalog.js'
import { texturize } from './places.js'

const COUNTER = 3.4

function frame(g, at, turn) { g.position.set(at[0], at[1] ?? 0, at[2]); g.rotation.y = D(turn); g.updateMatrixWorld(true) }
/** Local [x, y, z] in the set to world. */
const W = (g, x, y, z) => g.localToWorld(new T.Vector3(x, y, z))
/** A seat anchor: where the seated person's root goes, their facing, and the seat's top. */
function seat(g, x, z, top, face) { const p = W(g, x, top, z); return { x: p.x, y: top, z: p.z, yaw: face + (g.rotation.y * 180) / Math.PI } }
/** A surface with slots spread along it (left to right as seen from the front). */
function surface(g, x, y, z, w, d, n = 4, faceYaw = 0) {
  const pts = [...Array(n).keys()].map((i) => W(g, x - w / 2 + (w * (i + 0.5)) / n, y, z))
  return { y, w, d, at: W(g, x, y, z), slot: (i) => { const p = pts[Math.max(0, Math.min(n - 1, i))]; return [p.x, p.y, p.z] }, front: (i, dist = 1.6) => { const p = pts[Math.max(0, Math.min(n - 1, i))], a = D(faceYaw) + g.rotation.y; return [p.x + Math.sin(a) * dist, p.z + Math.cos(a) * dist] } }
}
function chair(parent, x, z, turn, color = '#9a6b3e') {
  const c = new T.Group(); box(c, 1.7, 0.25, 1.7, color, 0, RIG.seatHeight - 0.12, 0); box(c, 1.7, 2.0, 0.22, color, 0, RIG.seatHeight + 1.0, -0.78)
  for (const [lx, lz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) box(c, 0.18, RIG.seatHeight - 0.25, 0.18, '#5d4330', lx, (RIG.seatHeight - 0.25) / 2, lz)
  c.position.set(x, 0, z); c.rotation.y = D(turn); parent.add(c); return c
}
function windowPane(g, x, y, z, w, h, turn = 0, glass = '#bfe3ff') { const f = new T.Group(); box(f, w + 0.4, h + 0.4, 0.2, '#f4f1e8', 0, 0, 0); const p = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ color: glass, emissive: glass, emissiveIntensity: 0.25, roughness: 0.1 })); p.position.z = 0.11; f.add(p); box(f, 0.12, h, 0.25, '#f4f1e8', 0, 0, 0.05); f.position.set(x, y, z); f.rotation.y = D(turn); g.add(f); return f }
function lamp(g, x, y, z, color = '#ffe7c4', I = 26, range = 40) { const l = new T.PointLight(color, I, range, 1.4); l.position.set(x, y, z); g.add(l); return l }

const SETS = {
  /** A family kitchen 22 x 18: a counter along the back wall (top 3.4), a fridge, a table with two chairs, a window. */
  kitchen(g, o) {
    const fl = box(g, 22, 0.2, 18, o.floor ?? '#b88856', 0, -0.1, 0); fl.userData.tex = 'planks'
    box(g, 22, 12, 0.4, o.wall ?? '#f1e4c8', 0, 6, -9); box(g, 0.4, 12, 18, '#ead9b8', -11, 6, 0); box(g, 0.4, 12, 18, '#ead9b8', 11, 6, 0)
    box(g, 22, 0.3, 18, '#f6efe0', 0, 12, 0)
    const cab = box(g, 14, COUNTER - 0.15, 2.6, '#f4f1e8', -3, (COUNTER - 0.15) / 2, -7.6); cab.userData.building = false
    const top = box(g, 14.2, 0.25, 2.8, '#7b6a5a', -3, COUNTER - 0.125, -7.6); top.userData.tex = 'stone'
    for (let i = 0; i < 5; i++) box(g, 0.08, 2.4, 0.06, '#d8d2c4', -9.4 + i * 2.8, 1.5, -6.28)
    box(g, 14, 2.6, 1.4, '#f4f1e8', -3, 8.6, -8.2); windowPane(g, -3, 6.6, -8.75, 5, 3.0)
    box(g, 3.4, 7.4, 2.8, '#f6f7f8', 7.6, 3.7, -7.4); box(g, 3.42, 0.06, 2.82, '#cfd3d8', 7.6, 4.9, -7.4)
    box(g, 0.12, 1.4, 0.15, '#9aa0a8', 6.2, 6.0, -5.95); box(g, 0.12, 1.4, 0.15, '#9aa0a8', 6.2, 3.6, -5.95)
    const table = new T.Group(); box(table, 5, 0.3, 3.2, '#8a5a3a', 0, 2.9, 0); for (const [x, z] of [[-2.2, -1.3], [2.2, -1.3], [-2.2, 1.3], [2.2, 1.3]]) box(table, 0.3, 2.75, 0.3, '#5d4330', x, 1.375, z); table.position.set(4, 0, 2.5); g.add(table)
    chair(g, 0.6, 2.5, 90); chair(g, 7.4, 2.5, -90)
    box(g, 4, 0.05, 6, '#c8b48f', 4, 0.01, 2.5)
    lamp(g, 0, 10, 3, '#ffe7c4', o.night ? 22 : 30); lamp(g, -3, 9, -5, '#fff3dc', 10, 18)
    return {
      counter: surface(g, -3, COUNTER, -7.4, 12, 2.4, 5, 0),
      table: surface(g, 4, 3.05, 2.5, 4, 2.6, 3, 0),
      fridge: { door: W(g, 6.2, 4.5, -5.95), front: W(g, 7.6, 0, -4.2) },
      seats: [seat(g, 0.75, 2.5, RIG.seatHeight, 90), seat(g, 7.25, 2.5, RIG.seatHeight, -90)],
      marks: { counter: [W(g, -3, 0, -4.9).x, W(g, -3, 0, -4.9).z], door: [W(g, 9, 0, 6).x, W(g, 9, 0, 6).z], middle: [W(g, 0, 0, 1).x, W(g, 0, 0, 1).z] },
      wallPhoto: W(g, 7.6, 5.6, -5.98),
    }
  },
  /** A corner shop 26 x 20: a counter (top 3.4) with the till, shelves, a front door at +z. */
  shop(g, o) {
    const fl = box(g, 26, 0.2, 20, '#d9d4c8', 0, -0.1, 0); fl.userData.tex = 'tiles'
    box(g, 26, 12, 0.4, o.wall ?? '#e9eef2', 0, 6, -10); box(g, 0.4, 12, 20, '#dfe6ea', -13, 6, 0); box(g, 0.4, 12, 20, '#dfe6ea', 13, 6, 0); box(g, 26, 0.3, 20, '#f2f4f6', 0, 12, 0)
    box(g, 10, COUNTER - 0.15, 2.2, '#c0392b', -6, (COUNTER - 0.15) / 2, -3); const tp = box(g, 10.2, 0.25, 2.4, '#f4f1e8', -6, COUNTER - 0.125, -3); tp.userData.tex = 'none'
    box(g, 1.2, 1, 1, '#2b2f38', -8.5, COUNTER + 0.5, -3.2); box(g, 1, 0.6, 0.1, '#7ff0c8', -8.5, COUNTER + 0.7, -2.7)
    const cols = ['#d8433b', '#2f7de8', '#f2c230', '#2e9c6a', '#ff8fc8', '#e8792c']
    for (let s = 0; s < 3; s++) { const x = 3 + s * 3.4; box(g, 2.6, 8, 1.6, '#8a6a4a', x, 4, -8.6); for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) box(g, 0.45, 0.7, 0.5, cols[(s + r + k) % 6], x - 0.9 + k * 0.6, 1.6 + r * 1.8, -8.1) }
    for (let s = 0; s < 2; s++) { const z = -2 + s * 4; box(g, 1.6, 4, 6, '#8a6a4a', 9.4, 2, z); for (let r = 0; r < 2; r++) for (let k = 0; k < 6; k++) box(g, 0.5, 0.6, 0.45, cols[(s + r * 2 + k) % 6], 8.8, 1.4 + r * 1.6, z - 2.4 + k * 0.95) }
    const sg = sign(o.name ?? 'CORNER SHOP', 8, 1.3, '#c0392b', '#ffffff', 120); sg.position.set(0, 10, -9.78); g.add(sg)
    windowPane(g, -9, 6, -9.78, 4.6, 3.0)
    lamp(g, -6, 10, 0, '#fff6e6', 30); lamp(g, 6, 10, 0, '#fff6e6', 24)
    return {
      counter: surface(g, -6, COUNTER, -3, 9, 2.2, 4, 0),
      marks: { keeper: [W(g, -6, 0, -5.4).x, W(g, -6, 0, -5.4).z], customer: [W(g, -6, 0, -0.4).x, W(g, -6, 0, -0.4).z], door: [W(g, 4, 0, 9).x, W(g, 4, 0, 9).z], aisle: [W(g, 5, 0, -4).x, W(g, 5, 0, -4).z] },
      shelf: surface(g, 6.4, 3.2, -8.1, 9, 1, 6, 0),
      seats: [],
    }
  },
  /** A park: grass, a basketball court with a hoop and a scoreboard, two benches, trees, bunting. */
  park(g, o) {
    const gr = box(g, 90, 0.2, 90, '#5aa34a', 0, -0.1, 0); gr.userData.tex = 'grass'
    const ct = box(g, 22, 0.06, 32, '#3a6fc8', 0, 0.03, -6); ct.userData.tex = 'none'
    for (const [w, d, x, z] of [[22, 0.25, 0, 10], [22, 0.25, 0, -22], [0.25, 32, -11, -6], [0.25, 32, 11, -6], [22, 0.25, 0, -6]]) box(g, w, 0.02, d, '#f4f4f4', x, 0.07, z)
    const key = new T.Mesh(new T.CylinderGeometry(3.6, 3.6, 0.02, 40), mat('#e8792c')); key.position.set(0, 0.07, -17); g.add(key)
    const hoop = new T.Group(); box(hoop, 0.4, 10, 0.4, '#3a3f47', 0, 5, 0); box(hoop, 4.4, 2.8, 0.2, '#f4f4f4', 0, 10.2, 1.2); box(hoop, 1.6, 1.2, 0.22, '#d8433b', 0, 9.8, 1.31)
    const rim = new T.Mesh(new T.TorusGeometry(0.85, 0.08, 8, 24), mat('#e8572c')); rim.rotation.x = Math.PI / 2; rim.position.set(0, 9.2, 2.3); hoop.add(rim); hoop.position.set(0, 0, -23.5); g.add(hoop)
    const sb = new T.Group(); box(sb, 6, 3.2, 0.5, '#22242c', 0, 9, 0); for (const x of [-4, 4]) box(sb, 0.3, 9, 0.3, '#3a3f47', x * 0.6, 4.5, 0); const st = sign('GUEST  0   HOME  0', 5.4, 1.6, '#22242c', '#ffd23a', 110); st.position.set(0, 9, 0.27); sb.add(st); sb.position.set(14, 0, -22); g.add(sb)
    const bench = (x, z, turn) => { const b = new T.Group(); box(b, 6, 0.3, 1.5, '#9a6b3e', 0, RIG.seatHeight - 0.15, 0); box(b, 6, 1.4, 0.25, '#9a6b3e', 0, RIG.seatHeight + 0.9, -0.65); for (const bx of [-2.6, 2.6]) box(b, 0.25, RIG.seatHeight - 0.3, 1.3, '#3a3f47', bx, (RIG.seatHeight - 0.3) / 2, 0); b.position.set(x, 0, z); b.rotation.y = D(turn); g.add(b); return b }
    bench(-15, -4, 90); bench(-15, -14, 90)
    const cols = ['#d8433b', '#f2c230', '#2f7de8', '#2e9c6a', '#ff8fc8']
    for (let i = 0; i < 18; i++) { const f = new T.Mesh(new T.ConeGeometry(0.45, 0.9, 3), mat(cols[i % 5])); f.rotation.x = Math.PI; f.position.set(-12 + i * 1.4, 11.4 - Math.sin((i / 17) * Math.PI) * 1.2, 11); g.add(f) }
    for (const x of [-12.6, 12.6]) box(g, 0.25, 12, 0.25, '#3a3f47', x, 6, 11)
    for (const [x, z, s] of [[-28, -30, 1.2], [26, -28, 1.0], [-30, 12, 1.1], [30, 14, 1.3], [-22, 26, 0.9]]) { const t = new T.Group(); box(t, 0.9 * s, 4 * s, 0.9 * s, '#6b4a34', 0, 2 * s, 0); const c = new T.Mesh(new T.SphereGeometry(3.4 * s, 12, 10), mat('#4f8f3e')); c.position.y = 5.4 * s; c.castShadow = true; t.add(c); t.position.set(x, 0, z); t.userData.tree = true; g.add(t) }
    const ball = { rest: W(g, 3, 0.45, -10) }
    return {
      seats: [seat(g, -15, -5.2, RIG.seatHeight, 90), seat(g, -15, -2.8, RIG.seatHeight, 90), seat(g, -15, -15.2, RIG.seatHeight, 90), seat(g, -15, -12.8, RIG.seatHeight, 90)],
      marks: { free: [W(g, 0, 0, -8).x, W(g, 0, 0, -8).z], shot: [W(g, 0, 0, -14).x, W(g, 0, 0, -14).z], side: [W(g, -9, 0, -8).x, W(g, -9, 0, -8).z], gate: [W(g, 0, 0, 30).x, W(g, 0, 0, 30).z] },
      hoop: W(g, 0, 9.2, -21.2), ball, scoreboard: sb,
    }
  },
  /** A living room 24 x 18: a sofa (two seats), a coffee table, a TV, a window, a door at +x. */
  living(g, o) {
    const fl = box(g, 24, 0.2, 18, '#a8784e', 0, -0.1, 0); fl.userData.tex = 'planks'
    box(g, 24, 12, 0.4, o.wall ?? '#e8dcc6', 0, 6, -9); box(g, 0.4, 12, 18, '#e2d4bb', -12, 6, 0); box(g, 0.4, 12, 18, '#e2d4bb', 12, 6, 0); box(g, 24, 0.3, 18, '#f6efe0', 0, 12, 0)
    box(g, 8, 0.12, 6, '#7a8fb0', 0, 0.06, 0)
    const sofa = new T.Group(); box(sofa, 7.4, 1.4, 2.6, '#5b7bb5', 0, 0.9, 0); box(sofa, 7.4, 2.4, 0.7, '#4f6ea6', 0, 2.2, -1.1); for (const x of [-3.5, 3.5]) box(sofa, 0.6, 2.2, 2.6, '#4f6ea6', x, 1.2, 0); sofa.position.set(0, 0, -5); g.add(sofa)
    box(g, 4, 1.4, 2, '#7a5236', 0, 0.7, -0.6)
    const tv = new T.Group(); box(tv, 6, 1.4, 1.6, '#3a2a1e', 0, 0.7, 0); box(tv, 5, 3, 0.25, '#16181c', 0, 3.1, 0); const scr = new T.Mesh(new T.PlaneGeometry(4.6, 2.6), new T.MeshBasicMaterial({ color: '#3f6fb5' })); scr.position.set(0, 3.1, 0.14); tv.add(scr); tv.position.set(0, 0, 7.6); tv.rotation.y = Math.PI; g.add(tv)
    windowPane(g, -6, 6.4, -8.75, 4, 3)
    lamp(g, 0, 10, 0, '#ffe2b8', o.night ? 18 : 28); lamp(g, 9, 4, -7, '#ffcf8a', 8, 14)
    return { seats: [seat(g, -1.6, -4.6, 1.75, 0), seat(g, 1.6, -4.6, 1.75, 0)], table: surface(g, 0, 1.4, -0.6, 3.4, 1.6, 2, 0), marks: { door: [W(g, 10, 0, 4).x, W(g, 10, 0, 4).z], middle: [W(g, 0, 0, 2.5).x, W(g, 0, 0, 2.5).z] }, tvScreen: scr }
  },
  /** A police station front: a two-storey block, a door that opens, a lamp, a step; plus a desk just inside. */
  station(g, o) {
    const pv = box(g, 40, 0.2, 20, '#bdb7aa', 0, -0.1, 6); pv.userData.tex = 'tiles'
    const b = box(g, 24, 13, 12, '#8aa2c2', 0, 6.5, -6); b.userData.building = true
    box(g, 24.6, 0.6, 12.6, '#5f7593', 0, 13.3, -6)
    const s = sign('POLICE', 9, 1.8, '#1f3a6b', '#ffffff', 150); s.position.set(0, 10.4, 0.06); g.add(s)
    const blue = new T.Mesh(new T.BoxGeometry(0.8, 0.8, 0.8), new T.MeshStandardMaterial({ color: '#2f6fe8', emissive: '#2f6fe8', emissiveIntensity: 0.9 })); blue.position.set(0, 7.4, 0.3); g.add(blue)
    for (const x of [-7.5, 7.5]) windowPane(g, x, 6.5, 0.05, 4, 3)
    box(g, 6, 0.3, 2.2, '#a9a49a', 0, 0.15, 1.2)
    const hinge = new T.Group(); hinge.position.set(-2.1, 0.3, 0.12); g.add(hinge); const dr = box(hinge, 4.2, 7, 0.25, '#2e3d55', 2.1, 3.5, 0); box(hinge, 0.2, 0.5, 0.3, '#d6dbe2', 3.7, 3.4, 0.2); dr.userData.building = false
    box(g, 5, 7.6, 0.2, '#22262e', 0, 3.8, -0.05)
    lamp(g, 0, 8.5, 2.5, '#fff3dc', o.night ? 34 : 0, 22)
    return { door: { obj: hinge, handle: W(g, 1.6, 3.4, 0.6) }, marks: { door: [W(g, 0, 0, 3.4).x, W(g, 0, 0, 3.4).z], street: [W(g, 0, 0, 12).x, W(g, 0, 0, 12).z] }, seats: [] }
  },
  /** One park bench on its own (two seats), for streets and squares. */
  bench(g, o) {
    box(g, 7.4, 0.3, 1.5, '#9a6b3e', 0, RIG.seatHeight - 0.15, 0); box(g, 7.4, 1.4, 0.25, '#9a6b3e', 0, RIG.seatHeight + 0.9, -0.65)
    for (const x of [-3.2, 3.2]) box(g, 0.25, RIG.seatHeight - 0.3, 1.3, '#3a3f47', x, (RIG.seatHeight - 0.3) / 2, 0)
    return { seats: [seat(g, -1.8, 0.1, RIG.seatHeight, 0), seat(g, 1.8, 0.1, RIG.seatHeight, 0)], marks: {} }
  },
}
export const TOWN_SETS = Object.keys(SETS)

export function townSet(kind, { at = [0, 0, 0], turn = 0, night = false, ...o } = {}) {
  const make = SETS[kind]; if (!make) throw new Error(`townSet: unknown "${kind}". Kinds: ${TOWN_SETS.join(', ')}`)
  const g = new T.Group(); g.name = `set:${kind}`; frame(g, at, turn)
  const a = make(g, { night, ...o })
  texturize(g); g.updateMatrixWorld(true)
  ;(globalThis.FK_PLACES ??= []).push({ build: `set:town-${kind}`, theme: night ? 'night' : 'day', seed: 0, models: [] })
  return { root: g, kind, ...a }
}
