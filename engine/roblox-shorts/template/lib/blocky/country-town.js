// A suburban grid town for stories about land (episode 003): three avenues running north-south (x = -122, 0, 122), six
// streets east-west (z = 156 .. -624), a traffic circle where avenue 0 meets street -156, a river along the east edge
// (x 194..220) with a railway and a bridge, and houses on lots that a territory system can paint in country colours.
//
//   const town = countryTown({ seed: 31 }); scene.add(town.root)
//   town.lots            [{ id, ax, side, z0, z1, rect: [x0, x1, z0, z1], door: [x, z], yaw, house }]
//   const terr = territory(town)          terr.claim('L12', 'blue', t0, [x, z])   terr.apply(t)   terr.tags
//
// Everything here is deterministic. Sizes follow catalog.js RIG (a person is 5.2 tall).
import { T, D } from './core.js'
import { box, sign, mat } from './direct.js'
import { home, daylight, texturize, vehicle } from './places.js'
import { CITY_THEMES, tree } from './world.js'
import { STREET } from './catalog.js'

const rng = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
// Suburb scale (v2): a person is 5.5 tall; ranch houses ~20-24 wide on 40 x 44 lots; roads 22 wide with a yellow dashed
// centre line; sidewalks 6 wide on a 0.3 kerb. Ground layers (top faces): grass 0, road 0.08, house paths and paved
// lots 0.04-0.06, lane paint 0.12, the territory tint 0.14 (over lawns, paths and the gas station's pad), sidewalks 0.30. Overlaps that can't be avoided are settled with polygonOffset.
export const ROAD = 22, PAVE = 6, DEPTH = 44, KERB = 0.3, RING = 24
export const AVENUES = [-122, 0, 122], STREETS = [156, 0, -156, -312, -468, -624], ROUNDABOUT = [0, -156], RIVER = [194, 220]
const EDGE = ROAD / 2 + PAVE, ZN = STREETS[0] + 40, ZS = STREETS[STREETS.length - 1] - 40
export const RAIL_X = RIVER[0] - 5
export const GROUND = { tint: 0.14, road: 0.08, paint: 0.12, path: 0.06, pave: KERB, pad: 0.04 }

/** lots on one side of an avenue between two streets: 3 lots, trimmed where the traffic circle is */
function blockLots(ax, side, zTop, zBot) {
  let z1 = zTop - EDGE, z0 = zBot + EDGE
  const trim = RING + 6 - EDGE
  if (ax === ROUNDABOUT[0]) { if (zBot === ROUNDABOUT[1]) z0 += trim; if (zTop === ROUNDABOUT[1]) z1 -= trim }
  const n = 3, f = (z1 - z0) / n, out = []
  for (let i = 0; i < n; i++) { const b = z1 - i * f, a = b - f; out.push([a, b]) }
  return out
}

/**
 * specials: { lotId: 'petrol' | 'takeaway' | 'supermarket' | 'garden' | 'none' } replace the house on that lot.
 * Lot ids are stable: `${avenue index}${side < 0 ? 'w' : 'e'}${row}` with row 0 at the SOUTH end (+z; north is -z) (e.g. '1w4').
 */
export function countryTown({ seed = 31, theme = 'suburb', specials = {}, bare = [] } = {}) {   // bare: lot ids with no garden tree (where people walk)
  const TH = CITY_THEMES[theme] ?? CITY_THEMES.suburb, r = rng(seed), root = new T.Group(); root.name = 'countryTown'
  const ahead = (m, k = 1) => { m.material = m.material.clone(); Object.assign(m.material, { polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -k }); return m }
  /** a flat slab whose top face is at `top` */
  const slab = (w, d, c, x, top, z, tex, h = 0.24) => { const m = box(root, w, h, d, c, x, top - h / 2, z); m.userData.tex = tex; m.castShadow = false; m.receiveShadow = true; return m }
  const xW = AVENUES[0] - EDGE - DEPTH - 20, xE = RIVER[0] - 1.5
  // the land: two slabs that stop at the river banks
  const g = slab(RIVER[0] - 0.5 + 1400, 2600, TH.grass, (RIVER[0] - 0.5 - 1400) / 2, 0, (ZN + ZS) / 2, 'grass', 0.4)
  const far = slab(1400, 2600, TH.grass, RIVER[1] + 0.5 + 700, 0, (ZN + ZS) / 2, 'grass', 0.4)
  const [rx, rz] = ROUNDABOUT, nearRB = (x, z) => Math.hypot(x - rx, z - rz) < RING + 0.5
  const dash = (x, z, along) => { const m = box(root, along ? 0.45 : 4, 0.05, along ? 4 : 0.45, '#e8c23a', x, GROUND.paint - 0.025, z); m.castShadow = false; m.userData.tex = 'none' }
  // avenues: the road runs the whole length (the circle's disk sits on top of it, ahead in depth); sidewalks per block
  for (const x of AVENUES) {
    slab(ROAD, ZN - ZS, TH.road, x, GROUND.road, (ZN + ZS) / 2, 'asphalt')
    for (let z = ZN - 6; z > ZS + 2; z -= 9) if (!STREETS.some((s) => Math.abs(z - s) < ROAD / 2 + 3) && !nearRB(x, z) && Math.hypot(x - rx, z - rz) > RING + 3) dash(x, z, true)
    const stops = [ZN, ...STREETS.flatMap((s) => [s + ROAD / 2, s - ROAD / 2]), ZS]
    for (let i = 0; i < stops.length; i += 2) { let [za, zb] = [stops[i], stops[i + 1]]
      for (const s of [-1, 1]) { let a = za, b = zb; if (x === rx) { const IN = Math.sqrt(RING * RING - (ROAD / 2) ** 2) - 0.2; if (Math.abs(b - rz) < 1e-6 + ROAD / 2) b = rz + IN; if (Math.abs(a - rz) < 1e-6 + ROAD / 2) a = rz - IN }
        if (a - b > 0.5) slab(PAVE, a - b, TH.pave, x + s * (ROAD / 2 + PAVE / 2), GROUND.pave, (a + b) / 2, 'tiles', 0.44) } }
  }
  // streets: road and sidewalks between the avenues (the avenues' own pieces cover the corners)
  const xs = [xW, ...AVENUES.flatMap((a) => [a - ROAD / 2, a + ROAD / 2]), xE]
  for (const z of STREETS) {
    for (let i = 0; i < xs.length; i += 2) { const a = xs[i], b = xs[i + 1]; slab(b - a, ROAD, TH.road, (a + b) / 2, GROUND.road, z, 'asphalt') }
    for (let x = xW + 6; x < xE - 2; x += 9) if (!AVENUES.some((a) => Math.abs(x - a) < ROAD / 2 + 3) && Math.hypot(x - rx, z - rz) > RING + 3) dash(x, z, false)
    const ps = [xW, ...AVENUES.flatMap((a) => [a - EDGE, a + EDGE]), xE]
    for (let i = 0; i < ps.length; i += 2) { let a = ps[i], b = ps[i + 1]; if (z === rz) { const IN = Math.sqrt(RING * RING - (ROAD / 2) ** 2) - 0.2; if (Math.abs(b - (rx - EDGE)) < 1e-6) b = rx - IN; if (Math.abs(a - (rx + EDGE)) < 1e-6) a = rx + IN }
      for (const s of [-1, 1]) if (b - a > 0.5) slab(b - a, PAVE, TH.pave, (a + b) / 2, GROUND.pave, z + s * (ROAD / 2 + PAVE / 2), 'tiles', 0.44) }
  }
  // the traffic circle: a disk of road (ahead of the roads under it), a kerbed grass island, a sidewalk ring in four
  // arcs between the roads, dashed lane paint round the middle of the ring
  const ring = ahead(new T.Mesh(new T.CylinderGeometry(RING, RING, 0.24, 64), mat(TH.road)), 2); ring.position.set(rx, GROUND.road - 0.12, rz); ring.userData.tex = 'asphalt'; ring.receiveShadow = true; root.add(ring)
  const kerb = new T.Mesh(new T.CylinderGeometry(10.6, 10.6, 0.5, 48), mat('#d8d4cc')); kerb.position.set(rx, 0.34 - 0.25, rz); root.add(kerb)
  const island = new T.Mesh(new T.CylinderGeometry(10, 10, 0.5, 48), mat(TH.grass)); island.position.set(rx, 0.38 - 0.25, rz); island.userData.tex = 'grass'; island.receiveShadow = true; root.add(island)
  const gap = Math.asin((ROAD / 2 + 0.3) / RING)
  for (let k = 0; k < 4; k++) { const a0 = k * Math.PI / 2 + gap, a1 = (k + 1) * Math.PI / 2 - gap, sh = new T.Shape()
    sh.absarc(0, 0, RING + PAVE, a0, a1, false); sh.absarc(0, 0, RING, a1, a0, true)
    const m = ahead(new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 0.44, bevelEnabled: false, curveSegments: 24 }), mat(TH.pave)), 3); m.rotation.x = -Math.PI / 2; m.position.set(rx, GROUND.pave - 0.44, rz); m.userData.tex = 'tiles'; m.receiveShadow = true; root.add(m) }
  for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, rr = 17.3; if (Math.abs(Math.sin(a)) < 0.25 || Math.abs(Math.cos(a)) < 0.25) continue
    const m = ahead(box(root, 0.45, 0.05, 3.2, '#e8c23a', rx + Math.cos(a) * rr, GROUND.paint - 0.02, rz - Math.sin(a) * rr), 4); m.rotation.y = a; m.castShadow = false; m.userData.tex = 'none' }
  root.add(tree(rx + 3, rz - 2, 0.7, TH.leaf))
  // the river, its banks, bridges where the streets cross it
  const water = new T.Mesh(new T.PlaneGeometry(RIVER[1] - RIVER[0], 2600), new T.MeshStandardMaterial({ color: '#4a86b8', roughness: 0.25, metalness: 0.05 })); water.rotation.x = -Math.PI / 2; water.position.set((RIVER[0] + RIVER[1]) / 2, -0.9, (ZN + ZS) / 2); water.userData.tex = 'none'; root.add(water)
  const cut = box(root, RIVER[1] - RIVER[0], 0.2, 2600, '#6b5a40', (RIVER[0] + RIVER[1]) / 2, -1.6, (ZN + ZS) / 2); cut.castShadow = false
  for (const x of RIVER) { const bank = box(root, 1.0, 1.6, 2600, '#8a7a5a', x, -0.8, (ZN + ZS) / 2); bank.userData.tex = 'stone' }
  for (const z of STREETS) { const br = new T.Group(), L = RIVER[1] - RIVER[0] + 3
    box(br, L, 0.5, ROAD, TH.road, 0, GROUND.road - 0.25, 0).userData.tex = 'asphalt'
    for (const s of [-1, 1]) { box(br, L, 0.7, PAVE, TH.pave, 0, GROUND.pave - 0.35, s * (ROAD / 2 + PAVE / 2)).userData.tex = 'stone'; box(br, L, 1.2, 0.5, '#d8d4cc', 0, GROUND.pave + 0.6, s * (EDGE - 0.25)) }
    br.position.set((RIVER[0] + RIVER[1]) / 2, 0, z); br.userData.support = true; root.add(br)
    slab(60, ROAD, TH.road, RIVER[1] + 1.5 + 30, GROUND.road, z, 'asphalt') }
  // the railway along the west bank (Bernard's), sleepers and two rails
  const rails = new T.Group(); rails.name = 'railway'; root.add(rails)
  for (let z = ZN; z > ZS; z -= 1.6) box(rails, 2.4, 0.12, 0.4, '#6b4a34', RAIL_X, GROUND.road + 0.06, z).castShadow = false
  for (const s of [-0.7, 0.7]) box(rails, 0.14, 0.16, ZN - ZS, '#9aa0a8', RAIL_X + s, GROUND.road + 0.2, (ZN + ZS) / 2).castShadow = false
  // lots
  const lots = []
  AVENUES.forEach((ax, ai) => { for (const side of [-1, 1]) { let row = 0
    for (let k = 0; k < STREETS.length - 1; k++) for (const [z0, z1] of blockLots(ax, side, STREETS[k], STREETS[k + 1])) {
      const fx = ax + side * EDGE, x1 = fx + side * DEPTH, id = `${ai}${side < 0 ? 'w' : 'e'}${row++}`
      lots.push({ id, ax, ai, side, z0, z1, cz: (z0 + z1) / 2, front: fx, rect: [Math.min(fx, x1), Math.max(fx, x1), z0, z1], yaw: -side * Math.PI / 2, kind: specials[id] ?? 'house' })
    } } })
  const kinds = { petrol: petrolStation, takeaway, supermarket, garden: unclaimedGarden }
  for (const L of lots) {
    const fx = L.front
    if (L.kind === 'house') {
      const hx = fx + L.side * 22, h = home(r, TH, { h: 8 + Math.floor(r() * 3) * 0.7, w: 20 + Math.floor(r() * 5), d: 16, ranch: true }); h.position.set(hx, 0, L.cz); h.rotation.y = L.yaw; h.userData.building = true; root.add(h); L.house = h; L.hx = hx
      h.updateMatrixWorld(true); const dp = h.localToWorld(h.userData.door.at.clone()); L.door = [dp.x, dp.z]
      const path = box(root, Math.abs(dp.x - fx) + 0.4, 0.2, 3, TH.pave, (dp.x + fx) / 2, GROUND.path - 0.1, dp.z); path.userData.tex = 'cobble'; path.castShadow = false
      L.flagAt = [fx + L.side * 6, dp.z > L.cz ? L.z0 + 6 : L.z1 - 6]
      const t1 = r(), t2 = r(), t3 = r(); if (bare.includes(L.id)) continue
      root.add(tree(fx + L.side * (DEPTH - 6), L.cz + (t1 - 0.5) * 24, 0.8 + t2 * 0.4, TH.leaf))
      if (t3 < 0.55) root.add(tree(fx + L.side * 7, dp.z > L.cz ? L.z1 - 6 : L.z0 + 6, 0.7 + t3 * 0.4, TH.leaf))
    } else if (kinds[L.kind]) { const o = kinds[L.kind](L, TH, r); root.add(o.root); Object.assign(L, o.anchors) }
  }
  // Bernard's riverside: a jetty with a boat behind each east-side lot of the east avenue that he owns, factories on the far bank
  const port = (z) => { const j = new T.Group(); box(j, 12, 0.4, 4, '#9a7350', 6, 0.2, 0).userData.tex = 'wood'; for (let x = 1; x < 12; x += 3) for (const s of [-1, 1]) box(j, 0.4, 2.4, 0.4, '#6b4a34', x, -0.9, s * 1.8); j.userData.support = true
    const b = new T.Group(); box(b, 7.5, 1.5, 3, '#f4f1e8', 0, 0, 0); box(b, 7, 0.3, 2.4, '#c0392b', 0, 0.8, 0); box(b, 2.4, 1.8, 2.1, '#3f6b9a', -0.9, 1.8, 0); b.position.set(7, -0.6, 4); j.add(b); j.userData.boat = b
    j.position.set(RIVER[0], 0, z); root.add(j); return j }
  const chimneys = []
  const factory = (z) => { const f = new T.Group(); box(f, 26, 14, 18, '#a0523d', 0, 7, 0).userData.tex = 'brick'; for (let i = 0; i < 3; i++) { const rf = box(f, 8.8, 2.4, 18.2, '#5a5f68', -8.8 + i * 8.8, 15.2, 0); rf.rotation.z = 0.35 }
    const ch = new T.Group(); box(ch, 3, 22, 3, '#8a4030', 0, 11, 0).userData.tex = 'brick'; ch.position.set(8, 0, -4); f.add(ch); chimneys.push({ at: [RIVER[1] + 24 + 4, 22.5, z - 8] })
    box(f, 9, 5, 0.2, '#3a3f47', -4, 2.5, -9.1); const sg = sign('FACTORY', 11, 2.2, '#e8b830', '#2a2a2a', 70); sg.position.set(0, 11.5, -9.15); sg.rotation.y = Math.PI; f.add(sg)
    f.position.set(RIVER[1] + 24, 0, z); f.rotation.y = Math.PI / 2; f.userData.building = true; root.add(f); return f }
  const ports = [], factories = []
  const puffs = []
  const smoke = () => { for (const c of chimneys) for (let i = 0; i < 6; i++) { const m = new T.Mesh(new T.SphereGeometry(1.5, 10, 8), new T.MeshStandardMaterial({ color: '#e8e8ec', transparent: true, opacity: 0.8, roughness: 1 })); m.castShadow = false; m.userData.tex = 'none'; root.add(m); puffs.push({ m, c, i }) } }
  // the little train: an engine and two wagons on Bernard's rails (and later on the line to my gas station)
  const train = new T.Group(); train.name = 'train'
  const car = (c, x) => { const w = new T.Group(); box(w, 2.2, 1.6, 4.4, c, 0, 1.2, 0); for (const zz of [-1.4, 1.4]) for (const s of [-1, 1]) { const wh = new T.Mesh(new T.CylinderGeometry(0.45, 0.45, 0.25, 14), mat('#22242c')); wh.rotation.z = Math.PI / 2; wh.position.set(s * 1.15, 0.45, zz); w.add(wh) } w.position.z = x; train.add(w); return w }
  const eng = car('#2e7a55', 0); box(eng, 1.8, 1.4, 1.8, '#2e7a55', 0, 2.7, -1); box(eng, 0.6, 1.2, 0.6, '#22242c', 0, 2.6, 1.6); box(eng, 2.3, 0.2, 2.2, '#22242c', 0, 3.45, -1)
  const w1 = car('#9a6b3e', -5); const w2 = car('#9a6b3e', -10); box(w1, 1.6, 0.4, 3.4, '#f2c230', 0, 2.2, 0); box(w2, 1.6, 0.4, 3.4, '#f2c230', 0, 2.2, 0)
  train.userData.gold = [w1.children[w1.children.length - 1], w2.children[w2.children.length - 1]]
  train.scale.setScalar(1.5)
  root.add(train)
  // street lamps along the avenues, on the sidewalk by the kerb
  const lampHeads = []
  for (const x of AVENUES) for (let z = ZN - 10; z > ZS; z -= 52) { if (STREETS.some((s) => Math.abs(z + 4 - s) < EDGE + 2) || Math.hypot(x - rx, z - rz) < RING + 12) continue
    const l = new T.Group(); box(l, 0.4, 11, 0.4, '#2b2f38', 0, 5.5, 0); box(l, 2.4, 0.3, 0.3, '#2b2f38', -1.1, 11, 0); const hd = new T.Mesh(new T.BoxGeometry(1.1, 0.34, 0.7), new T.MeshStandardMaterial({ color: '#fff4c8', emissive: '#ffd890', emissiveIntensity: 0 })); hd.position.set(-2.0, 10.8, 0); l.add(hd); lampHeads.push(hd); l.position.set(x + ROAD / 2 + 0.9, GROUND.pave, z + 4); root.add(l) }
  // the edge of town: a belt of trees, rolling hills all round, a water tower
  const cx = (xW + RIVER[1]) / 2, cz = (ZN + ZS) / 2
  for (let i = 0; i < 170; i++) { const a = (i / 170) * Math.PI * 2, x = cx + Math.cos(a) * 300, z = cz + Math.sin(a) * 520; if (x > RIVER[0] - 10 && x < RIVER[1] + 10) continue; root.add(tree(x + (r() - 0.5) * 20, z + (r() - 0.5) * 20, 1 + r() * 0.8, TH.leaf)) }
  for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2 + r() * 0.1, d = 1000 + r() * 200, hill = new T.Mesh(new T.SphereGeometry(1, 28, 14), mat(['#5a8540', '#4f7a3a', '#628b47'][i % 3], 1))
    hill.scale.set(260 + r() * 160, 70 + r() * 70, 160 + r() * 80); hill.position.set(cx + Math.cos(a) * d, -10, cz + Math.sin(a) * d * 1.15); hill.rotation.y = -a; hill.castShadow = false; hill.userData.tex = 'none'; hill.userData.hill = true; root.add(hill) }
  const tower = (x, z) => { const tw = new T.Group(); for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const lg = box(tw, 0.9, 42, 0.9, '#8f949b', sx * 5, 21, sz * 5); lg.rotation.z = sx * 0.05; lg.rotation.x = -sz * 0.05 }
    for (const y of [12, 26]) { box(tw, 11, 0.4, 0.4, '#8f949b', 0, y, 5); box(tw, 11, 0.4, 0.4, '#8f949b', 0, y, -5); box(tw, 0.4, 0.4, 11, '#8f949b', 5, y, 0); box(tw, 0.4, 0.4, 11, '#8f949b', -5, y, 0) }
    const tank = new T.Mesh(new T.CylinderGeometry(9, 9, 11, 32), mat('#b9bcc2', 0.6)); tank.position.y = 47; tw.add(tank)
    const cap = new T.Mesh(new T.ConeGeometry(9.6, 5, 32), mat('#9a9ea6', 0.6)); cap.position.y = 55; tw.add(cap)
    tw.position.set(x, 0, z); tw.userData.building = true; root.add(tw); return tw }
  tower(xW - 70, ZN + 60); tower(RIVER[1] + 110, ZS + 80)
  texturize(root)
  const sky = daylight(root, TH)
  root.userData.world = true
  ;(globalThis.FK_PLACES ??= []).push({ build: 'world:countryTown', theme, seed, models: [] })
  const town = {
    root, lots, TH, train, lampHeads, water, ...sky,
    lot: (id) => { const l = lots.find((q) => q.id === id); if (!l) throw new Error(`countryTown: no lot ${id}`); return l },
    /** hide parked cars near a spot (where the story parks or walks); returns how many */
    clearCars(x, z, rad) { let n = 0; root.traverse((o) => { if (o.userData.parked && o.visible) { const v = o.getWorldPosition(new T.Vector3()); if (Math.hypot(v.x - x, v.z - z) < rad) { o.visible = false; n++ } } }); return n },
    lotAt: (x, z) => lots.find((l) => x >= l.rect[0] && x <= l.rect[1] && z >= l.rect[2] && z <= l.rect[3]),
    ports: (zs) => { for (const z of zs) ports.push(port(z)); return ports },
    factories: (zs) => { for (const z of zs) factories.push(factory(z)); smoke(); return factories },
    /** The train at distance s along a path of [x, z] points (yaw follows the path). Wagons trail behind on the same path. */
    trainAt(path, s) {
      const seg = []; let tot = 0; for (let i = 1; i < path.length; i++) { const L = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); seg.push(L); tot += L }
      const at = (d) => { d = Math.max(0, Math.min(tot, d)); let i = 0; while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++ } const a = path[i], b = path[i + 1], k = d / (seg[i] || 1); return { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) } }
      const p = at(s); train.position.set(p.x, 0.25, p.z); train.rotation.y = p.yaw
      train.children.forEach((w, i) => { if (i === 0) { w.position.set(0, 0, 0); w.rotation.y = 0; return } const q = at(s - i * 5 * train.scale.x); const lp = train.worldToLocal(new T.Vector3(q.x, 0.25, q.z)); w.position.set(lp.x, 0, lp.z); w.rotation.y = q.yaw - p.yaw })
      return { ...p, total: tot }
    },
    /** chimney smoke at time t (deterministic) */
    tick(t) { for (const { m, c, i } of puffs) { const u = ((t * 0.25 + i / 6) % 1), s = 1 + u * 2.6; m.position.set(c.at[0] + u * 3, c.at[1] + u * 12, c.at[2] - u * 1.5); m.scale.setScalar(s); m.material.opacity = 0.75 * (1 - u) } },
  }
  return town
}

// ---------------------------------------------------------------- special lots
function signBoard(text, w, h, bg, fg, size) { const s = sign(text, w, h, bg, fg, size); s.userData.tex = 'none'; return s }
function local(L) { const g = new T.Group(); g.position.set(L.front, 0, L.cz); g.rotation.y = L.side * Math.PI / 2; return g }   // +z points into the lot, away from the road
const toWorld = (g, x, z) => { g.updateMatrixWorld(true); const v = g.localToWorld(new T.Vector3(x, 0, z)); return [v.x, v.z] }
/** a parked car (kind from the shared vehicle set), facing along local z or x */
function parked(g, r, x, z, ry) { const v = vehicle(['sedan', 'hatch', 'pickup', 'sedan', 'van'][Math.floor(r() * 5)], ['#c0392b', '#2f6fb8', '#e8e4da', '#2e7a55', '#8d93a3', '#22242c', '#d9a43a'][Math.floor(r() * 7)]); v.position.set(x, 0.1, z); v.rotation.y = ry; v.userData.parked = true; g.add(v); return v }

/** A gas station: a pad, a canopy over two pumps (lit underneath), a store at the back, a GAS price sign.
 *  anchors: pumps [[x,z]], kioskDoor, flagAt, under (stand spot), tintY (the territory tint sits on the pad) */
function petrolStation(L, TH) {
  const g = local(L)
  const pad = box(g, 36, 0.2, 40, '#5a5e66', 0, GROUND.pad - 0.1, 20); pad.userData.tex = 'asphalt'; pad.castShadow = false
  for (const x of [-9, 9]) for (const z of [9, 21]) box(g, 0.8, 9, 0.8, '#f4f4f0', x, 4.6, z)
  box(g, 24, 1.3, 19, '#f4f4f0', 0, 9.6, 15); box(g, 24.2, 0.9, 19.2, '#2f8f5a', 0, 9.9, 15)
  const glow = new T.Mesh(new T.PlaneGeometry(22, 17), new T.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff6dc', emissiveIntensity: 0 })); glow.rotation.x = Math.PI / 2; glow.position.set(0, 8.93, 15); glow.userData.tex = 'none'; g.add(glow)
  const pumps = []
  for (const x of [-4.2, 4.2]) { const p = new T.Group(); box(p, 2, 4.4, 1.3, '#f4f4f0', 0, 2.3, 0); box(p, 2.02, 1.1, 1.32, '#2f8f5a', 0, 3.8, 0); box(p, 1.3, 0.8, 0.05, '#22242c', 0, 2.9, 0.68); box(p, 0.35, 0.8, 0.4, '#22242c', 0.8, 2.0, 0.7); box(p, 2.8, 0.4, 2.2, '#c9ced6', 0, 0.3, 0); p.position.set(x, 0.1, 15); g.add(p); pumps.push(p) }
  const kiosk = new T.Group(); box(kiosk, 22, 8, 10, '#f4f1e8', 0, 4, 0).userData.tex = 'siding'; box(kiosk, 22.4, 1, 10.4, '#2f8f5a', 0, 8.3, 0); box(kiosk, 9, 3.6, 0.1, '#bfe3ff', -4.5, 2.6, -5.05); box(kiosk, 2.4, 4.6, 0.1, '#5a6b7a', 5, 2.3, -5.05)
  const ks = signBoard('GAS & SNACKS', 12, 1.6, '#2f8f5a', '#ffffff', 80); ks.position.set(0, 6.6, -5.1); ks.rotation.y = Math.PI; kiosk.add(ks)
  kiosk.position.set(0, 0.1, 35); kiosk.userData.building = true; g.add(kiosk)
  const pole = new T.Group(); box(pole, 0.6, 12, 0.6, '#3a3f47', 0, 6, 0); const ps = signBoard('GAS', 5, 2.4, '#2f8f5a', '#ffffff', 110); ps.position.set(0, 12.2, 0.35); pole.add(ps); const pr = signBoard('$3.49', 5, 2, '#22242c', '#ffd84a', 100); pr.position.set(0, 9.8, 0.35); pole.add(pr); pole.position.set(-14, 0.1, 2.5); pole.rotation.y = Math.PI; g.add(pole)
  return { root: g, anchors: { glow, pumps: [toWorld(g, -4.2, 15), toWorld(g, 4.2, 15)], under: toWorld(g, 0, 11), kioskDoor: toWorld(g, 5, 29.4), flagAt: toWorld(g, 14, 4), door: toWorld(g, 5, 29.4) } }
}

/** A Chinese takeout: a small shop with a red and gold sign, lanterns, a counter window. */
function takeaway(L, TH, r) {
  const g = local(L)
  const sh = new T.Group(); box(sh, 22, 10, 14, '#e9dcc4', 0, 5, 0).userData.tex = 'brick'; box(sh, 22.6, 0.9, 14.6, '#7a2a22', 0, 10.4, 0)
  const s = signBoard('GOLDEN DRAGON', 17, 2.4, '#b8241c', '#ffd84a', 80); s.position.set(0, 8.4, -7.1); s.rotation.y = Math.PI; sh.add(s)
  const s2 = signBoard('CHINESE TAKEOUT', 11, 1.3, '#ffd84a', '#b8241c', 80); s2.position.set(0, 6.6, -7.1); s2.rotation.y = Math.PI; sh.add(s2)
  box(sh, 9, 3.6, 0.1, '#ffe7b0', -4.5, 2.8, -7.05); box(sh, 2.6, 4.6, 0.1, '#7a2a22', 5.5, 2.3, -7.05)
  for (const x of [-8.5, 8.5]) { const ln = new T.Mesh(new T.SphereGeometry(0.8, 12, 10), new T.MeshStandardMaterial({ color: '#d8322c', emissive: '#d8322c', emissiveIntensity: 0.4 })); ln.scale.y = 1.2; ln.position.set(x, 6.6, -7.9); sh.add(ln) }
  sh.position.set(0, 0, 22); sh.userData.building = true; g.add(sh)
  const path = box(g, 6, 0.2, 15, '#c9c4ba', 5.5, GROUND.path - 0.1, 7.5); path.userData.tex = 'tiles'; path.castShadow = false
  parked(g, r, -12, 9, 0)
  return { root: g, anchors: { door: toWorld(g, 5.5, 13.6), counter: toWorld(g, -4.5, 13.4), flagAt: toWorld(g, -14, 3) } }
}

/** A supermarket over two lots (mark the next lot in row order 'none'): a long flat-roofed store with a white-on-green
 *  sign on its parapet, a glass front, and a parking lot with yellow bays and parked cars in front. */
function supermarket(L, TH, r) {
  const g = local(L), sx = 20 * L.side
  const b = new T.Group(); box(b, 60, 11, 22, '#cfc6b4', 0, 5.5, 0).userData.tex = 'brick'; box(b, 60.6, 1.0, 22.6, '#8a8478', 0, 11.4, 0)
  box(b, 18, 4, 1.2, '#e6dfcf', 0, 12.6, -11.4)   // the parapet that carries the sign
  const s = signBoard('SUPERMARKET', 15, 2.6, '#3f8a4a', '#ffffff', 90); s.position.set(0, 12.6, -12.05); s.rotation.y = Math.PI; b.add(s)
  box(b, 22, 6, 0.1, '#bfe3ff', 0, 3.2, -11.05); for (let x = -10; x <= 10; x += 4) box(b, 0.3, 6, 0.2, '#e8e8e8', x, 3.2, -11.1)
  b.position.set(sx, 0, 32); b.userData.building = true; b.userData.roofY = 11.9; g.add(b)
  const lotPad = box(g, 78, 0.2, 20, '#4a4e55', sx, GROUND.pad - 0.1, 10.5); lotPad.userData.tex = 'asphalt'; lotPad.castShadow = false
  for (let i = 0; i <= 12; i++) { const m = box(g, 0.35, 0.05, 7, '#e8c23a', sx - 33 + i * 5.5, GROUND.pad + 0.02, 15.5); m.castShadow = false; m.userData.tex = 'none' }
  for (const i of [1, 4, 5, 9, 11]) parked(g, r, sx - 33 + (i + 0.5) * 5.5, 15.5, 0)
  for (let i = 0; i < 4; i++) { const tr = new T.Group(); box(tr, 1.6, 1.1, 2.4, '#c9ced6', 0, 1.6, 0); for (const zz of [-0.9, 0.9]) box(tr, 0.3, 0.6, 0.3, '#22242c', 0, 0.3, zz); tr.position.set(sx + 18 + i * 1.9, 0.1, 19.5); g.add(tr) }
  return { root: g, anchors: { door: toWorld(g, sx, 19.6), apron: toWorld(g, sx, 8), roof: [...toWorld(g, sx - 8, 28), 11.9], roofEdge: toWorld(g, sx - 8, 22), flagAt: toWorld(g, sx + 34, 3) } }
}

/** The one plot nobody has claimed: a bare lawn with a low hedge round it and a garden bench. */
function unclaimedGarden(L, TH) {
  const g = local(L), half = (L.z1 - L.z0) / 2 - 1
  const hedge = (w, d, x, z) => { box(g, w, 1.8, d, '#3d6b34', x, 0.9, z).userData.tex = 'grass' }
  hedge(2 * half, 1.2, 0, 41); for (const s of [-1, 1]) hedge(half - 3, 1.2, s * (half + 3) / 2, 1.2)   // a gap in the front hedge: the gate
  for (const s of [-1, 1]) hedge(1.2, 40, s * half, 21)
  const bench = new T.Group(); box(bench, 4.5, 0.3, 1.4, '#9a7350', 0, 1.6, 0); for (const x of [-1.9, 1.9]) box(bench, 0.3, 1.6, 1.3, '#5a3d28', x, 0.8, 0); bench.position.set(0, 0, 30); g.add(bench)
  return { root: g, anchors: { centre: toWorld(g, 0, 21), gate: toWorld(g, 0, 1.2), flagAt: toWorld(g, 0, 16) } }
}

// ================================================================ territory: who owns which lot, as a function of t
export const COUNTRY_COLORS = { blue: '#2f6fe8', red: '#e8322a', gold: '#f2b822', purple: '#9a3fe0', teal: '#1fc2b0', pink: '#f05aa8', green: '#38c23e' }

/** A lawn overlay for one lot: shows the owner's colour, and floods a new owner's colour out from a point. */
function paintMaterial() {
  const u = { uOld: { value: new T.Color() }, uOldA: { value: 0 }, uNew: { value: new T.Color() }, uC: { value: new T.Vector2() }, uR: { value: 0 }, uW: { value: 0.22 }, uA: { value: 0.7 }, uRect: { value: new T.Vector4() }, uEdge: { value: new T.Vector4() }, uBW: { value: 0 } }
  const m = new T.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 1, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 })
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform vec3 uOld; uniform float uOldA; uniform vec3 uNew; uniform vec2 uC; uniform float uR; uniform float uW; uniform float uA; uniform vec4 uRect; uniform vec4 uEdge; uniform float uBW;')
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'float dd = distance(vW.xz, uC); float kk = 1.0 - smoothstep(uR - 0.8, uR, dd); vec3 cc = mix(mix(uOld, uNew, kk), vec3(1.0), uW); float aa = mix(uOldA, 1.0, kk) * uA; if (aa < 0.01) discard; float eb = 1e3; if (uEdge.x > 0.5) eb = min(eb, vW.x - uRect.x); if (uEdge.y > 0.5) eb = min(eb, uRect.y - vW.x); if (uEdge.z > 0.5) eb = min(eb, vW.z - uRect.z); if (uEdge.w > 0.5) eb = min(eb, uRect.w - vW.z); if (eb < uBW) { cc = min(mix(uOld, uNew, kk) * 1.25, vec3(1.0)); aa = max(aa, 0.97); } vec4 diffuseColor = vec4(cc, aa);')
  }
  m.customProgramCacheKey = () => 'territoryPaint'
  m.userData.u = u
  return m
}

export function territory(town, { colors = COUNTRY_COLORS } = {}) {
  const claims = [], paints = new Map(), extra = []
  const root = new T.Group(); root.name = 'territory'; town.root.add(root)
  const paintRect = (key, [x0, x1, z0, z1], shape) => { const m = paintMaterial(), geo = shape ?? new T.PlaneGeometry(x1 - x0, z1 - z0); const p = new T.Mesh(geo, m); p.rotation.x = -Math.PI / 2; p.position.set((x0 + x1) / 2, GROUND.tint, (z0 + z1) / 2); p.receiveShadow = true; p.renderOrder = 2; p.userData.tex = 'none'; p.userData.paint = true; root.add(p); paints.set(key, p); return p }
  for (const L of town.lots) { const p = paintRect(L.id, L.rect); p.material.userData.u.uRect.value.set(...L.rect) }
  // lots that share an edge (same avenue side, next row in the same block): the border between them shows only if owners differ
  const nb = new Map(); for (const L of town.lots) nb.set(L.id, { z0: town.lots.find((M) => M !== L && M.ax === L.ax && M.side === L.side && Math.abs(M.z1 - L.z0) < 0.01)?.id, z1: town.lots.find((M) => M !== L && M.ax === L.ax && M.side === L.side && Math.abs(M.z0 - L.z1) < 0.01)?.id })
  /** Any other area that can be owned: a half-disc of the roundabout island, a car park. */
  const area = (key, rect, shape, at) => { const p = paintRect(key, rect, shape); if (at) p.position.set(at[0], at[1], at[2]); p.material.polygonOffsetUnits = -8; return p }   // a fixed bias too: areas lie over raised kerbs and islands, which a slope-only offset can't separate from high up
  const T_ = {
    root, claims, colors,
    area,
    /** key owned by country from time t, the colour spreading from `from` [x, z] over `dur` (0 = instantly, e.g. at the start). */
    claim(key, country, t = -1, from = null, dur = 1.2) { claims.push({ key, country, t, from, dur }); claims.sort((a, b) => a.t - b.t); return T_ },
    ownerAt(key, t) { let o = null; for (const c of claims) if (c.key === key && c.t <= t) o = c.country; return o },
    /** Every key's owner at t ({ key: country }). */
    mapAt(t) { const m = {}; for (const c of claims) if (c.t <= t) m[c.key] = c.country; return m },
    count(country, t) { return Object.values(T_.mapAt(t)).filter((c) => c === country).length },
    /** map: from the air the tint is stronger (less white, more opaque) so borders read on a phone */
    apply(t, { map = false } = {}) {
      for (const [key, p] of paints) {
        const u = p.material.userData.u; let prev = null, cur = null; u.uW.value = 0; u.uA.value = map ? 0.72 : 0.56
        const n = nb.get(key); if (n) { const me = T_.ownerAt(key, t), diff = (id) => !id || T_.ownerAt(id, t) !== me; u.uEdge.value.set(1, 1, 1, 1); u.uBW.value = map ? 1.1 : 0.45; void diff } else u.uBW.value = 0
        for (const c of claims) { if (c.key !== key || c.t > t) continue; prev = cur; cur = c }
        if (!cur) { u.uOldA.value = 0; u.uR.value = 0; continue }
        const k = cur.dur > 0 ? Math.min(1, (t - cur.t) / cur.dur) : 1
        u.uNew.value.set(colors[cur.country] ?? cur.country)
        if (prev) { u.uOld.value.set(colors[prev.country] ?? prev.country); u.uOldA.value = 1 } else { u.uOld.value.set('#ffffff'); u.uOldA.value = 0 }
        const pos = p.position, w = p.geometry.parameters?.width ?? 30, h = p.geometry.parameters?.height ?? 30, from = cur.from ?? [pos.x, pos.z]
        u.uC.value.set(from[0], from[1]); u.uR.value = k >= 1 ? 999 : (1 - Math.pow(1 - k, 2)) * Math.hypot(w, h) * 1.05
      }
      for (const f of extra) f(t)
    },
    onApply(f) { extra.push(f) },
  }
  return T_
}

/** Shapes for the roundabout island halves (west and east), in its local plane (x, -z after the plane's rotation). */
export function halfDisc(r = 8, west = true) {
  const s = new T.Shape(); s.moveTo(0, -r); s.absarc(0, 0, r, -Math.PI / 2, Math.PI / 2, west); s.lineTo(0, -r)
  return new T.ShapeGeometry(s, 24)
}

/** A straight-up Map View camera over [x, z]: height h, a slow glide along `drift` [dx, dz] over the shot (u 0..1). */
export function mapView(d, at, { h = 150, drift = [0, 0], u = 0, fov = 46, push = 0 } = {}) {
  const x = at[0] + drift[0] * u, z = at[1] + drift[1] * u, hh = h * (1 - push * u)
  d.camFree([x, hh, z + 0.01 * hh], [x, 0, z], fov); d.allowEmpty()
}

/** Country name tags over capital houses (drawn on the 2D overlay, like the wanted stars). tags: [{ at: [x,y,z], name, color, rank }] */
export function drawTags(ctx, W, H, camera, tags) {
  const v = new T.Vector3()
  for (const g of tags) {
    v.set(...g.at); const dist = camera.position.distanceTo(v); v.project(camera); if (v.z > 1 || Math.abs(v.x) > 0.95 || Math.abs(v.y) > 0.95) continue
    const x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H, s = Math.max(0.6, Math.min(1.4, 60 / dist)) * H * 0.018
    ctx.save(); ctx.font = `800 ${Math.round(s * 1.6)}px Montserrat, 'Arial Black', sans-serif`; const label = g.rank ? `${g.name}  ${g.rank}` : g.name, w = ctx.measureText(label).width + s * 3.4, h = s * 2.6
    ctx.globalAlpha = g.alpha ?? 1; ctx.fillStyle = 'rgba(20,22,30,0.78)'; ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2); ctx.fill()
    ctx.fillStyle = g.color; ctx.beginPath(); ctx.arc(x - w / 2 + h / 2, y, s * 0.7, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#ffffff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillText(label, x - w / 2 + h * 0.95, y + s * 0.08); ctx.restore()
  }
}
void D; void sign
