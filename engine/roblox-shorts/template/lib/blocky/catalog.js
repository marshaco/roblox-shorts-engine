// The catalog: one scale for the whole town, measured from the Classic rig, and what every common prop and vehicle is:
// its size, where it rests, how a hand holds it. The director names things ("a sandwich", "park the sedan at the kerb");
// the engine reads their dimensions here instead of guessing coordinates.
//
// Units are studs. A grown-up Classic character (scale 1) is 5.2 tall.
import { T } from './core.js'

export const RIG = {
  height: 5.2, headCentre: 4.45, shoulder: 3.5, hip: 2.0, armLength: 2.0, handWidth: 0.99,
  seatHeight: 1.6,          // a chair or bench seat a person sits on comfortably (sitting root drops 2.45)
  sitDrop: 2.45,            // root y = seat top - sitDrop when seated
  reach: 2.6,               // how far in front of the shoulder a hand reaches with the arm straight
  handoverGap: 2.1,         // the distance between two people handing something over (root to root)
  doorMin: [4.2, 7.0],      // a door a person fits through: width, height
  walk: 2.4, stroll: 1.8, hurry: 3.4, run: 5.6,   // speeds in studs a second
}

/** Vehicle scale so a car's roof is about 3/4 of a person (Roblox proportions); the models were drawn at about half. */
export const VEHICLE_RIG_SCALE = { sedan: 1.42, taxi: 1.42, police: 1.42, hatch: 1.42, pickup: 1.32, van: 1.2, icecream: 1.2, bus: 1.55, truck: 1.3 }
/** The expected roof height range for a car, as a fraction of RIG.height (the validator flags anything outside it). */
export const VEHICLE_ROOF = { car: [0.66, 0.92], van: [0.85, 1.15], bus: [1.1, 1.5], truck: [1.0, 1.4] }
export const vehicleClass = (kind) => (['van', 'icecream'].includes(kind) ? 'van' : kind === 'bus' ? 'bus' : kind === 'truck' ? 'truck' : 'car')

/** The suburb and city street (world.js / places.js): one road along z. */
export const STREET = { axis: 'z', centre: 10.5, width: 14, road: -0.2, kerbs: [3.5, 17.5], pavements: [[-3.5, 3.5], [17.5, 24.5]], z: [-155, 45], kerbGap: 0.35 }

// ------------------------------------------------------------------ props
const mat = (c, r = 0.8) => new T.MeshStandardMaterial({ color: c, roughness: r })
function box(g, w, h, d, c, x, y, z) { const m = new T.Mesh(new T.BoxGeometry(w, h, d), typeof c === 'string' ? mat(c) : c); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; m.userData.tex = 'none'; g.add(m); return m }
function cyl(g, r0, r1, h, c, x, y, z, n = 16) { const m = new T.Mesh(new T.CylinderGeometry(r0, r1, h, n), mat(c)); m.position.set(x, y, z); m.castShadow = true; m.userData.tex = 'none'; g.add(m); return m }
function label(w, h, draw) { const c = document.createElement('canvas'); c.width = 256; c.height = Math.round(256 * h / w); draw(c.getContext('2d'), c.width, c.height); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t }

/**
 * Each prop: make() builds it with its origin at the bottom centre (so it rests on a surface at y = 0 of the surface).
 * size: [w, h, d]. grip: where it sits in the hand socket (socket frame: -y runs down the arm to the fingers, +z is the
 * palm's forward), pos + rot in degrees. hands: 1 or 2. eat/drink: it can be consumed (stages k 0..1 via userData.bite).
 */
export const PROPS = {
  sandwich: { size: [0.9, 0.42, 0.9], hands: 1, eat: true, grip: { pos: [0, -0.05, 0.32], rot: [90, 0, 0] },
    make() { const g = new T.Group(), a = box(g, 0.86, 0.14, 0.86, '#e9c98f', 0, 0.07, 0), l = box(g, 0.92, 0.07, 0.92, '#5aa34a', 0, 0.175, 0), ch = box(g, 0.84, 0.06, 0.84, '#f2c230', 0, 0.24, 0), b = box(g, 0.86, 0.14, 0.86, '#e9c98f', 0, 0.34, 0)
      g.userData.layers = [a, l, ch, b]; g.userData.bite = (k) => { const s = 1 - 0.75 * k; for (const m of g.userData.layers) { m.scale.x = s; m.position.x = -(1 - s) * 0.43 } g.visible = k < 0.999 }; return g } },
  bread: { size: [0.86, 0.14, 0.86], hands: 1, grip: { pos: [0, -0.05, 0.25], rot: [90, 0, 0] }, make() { const g = new T.Group(); box(g, 0.86, 0.14, 0.86, '#e9c98f', 0, 0.07, 0); return g } },
  lettuce: { size: [0.92, 0.07, 0.92], hands: 1, grip: { pos: [0, -0.05, 0.22], rot: [90, 0, 0] }, make() { const g = new T.Group(); box(g, 0.92, 0.07, 0.92, '#5aa34a', 0, 0.035, 0); return g } },
  cheese: { size: [0.84, 0.06, 0.84], hands: 1, grip: { pos: [0, -0.05, 0.22], rot: [90, 0, 0] }, make() { const g = new T.Group(); box(g, 0.84, 0.06, 0.84, '#f2c230', 0, 0.03, 0); return g } },
  plate: { size: [1.6, 0.12, 1.6], hands: 1, grip: { pos: [0, -0.05, 0.6], rot: [90, 0, 0] }, make() { const g = new T.Group(); cyl(g, 0.8, 0.7, 0.12, '#f4f4f0', 0, 0.06, 0, 24); return g } },
  phone: { size: [0.42, 0.74, 0.07], hands: 1, grip: { pos: [0, -0.18, 0.12], rot: [-20, 180, 0] },
    make({ screen = '#9ad4ff', lit = false } = {}) { const g = new T.Group(); box(g, 0.42, 0.74, 0.07, '#1b1d22', 0, 0.37, 0); const s = new T.Mesh(new T.PlaneGeometry(0.36, 0.64), new T.MeshBasicMaterial({ color: lit ? '#dff0ff' : screen })); s.position.set(0, 0.37, 0.04); g.add(s); g.userData.screen = s; return g } },
  mug: { size: [0.5, 0.6, 0.5], hands: 1, drink: true, grip: { pos: [0, -0.2, 0.36], rot: [0, 0, 0] }, make({ color = '#d8433b' } = {}) { const g = new T.Group(); cyl(g, 0.25, 0.23, 0.6, color, 0, 0.3, 0); box(g, 0.08, 0.3, 0.2, color, 0.3, 0.32, 0); return g } },
  can: { size: [0.34, 0.6, 0.34], hands: 1, drink: true, grip: { pos: [0, -0.2, 0.3], rot: [0, 0, 0] }, make({ color = '#2f7de8' } = {}) { const g = new T.Group(); cyl(g, 0.17, 0.17, 0.6, color, 0, 0.3, 0); cyl(g, 0.15, 0.15, 0.02, '#cfd4dc', 0, 0.61, 0); return g } },
  keys: { size: [0.5, 0.7, 0.1], hands: 1, grip: { pos: [0, -0.05, 0.18], rot: [0, 0, 0] },
    make() { const g = new T.Group(); const r = new T.Mesh(new T.TorusGeometry(0.18, 0.04, 8, 16), new T.MeshStandardMaterial({ color: '#c9ced6', roughness: 0.4, metalness: 0.6 })); r.position.y = 0.55; g.add(r); box(g, 0.1, 0.45, 0.04, '#d8b84a', 0.1, 0.27, 0); box(g, 0.3, 0.3, 0.12, '#22242c', -0.2, 0.25, 0); return g } },
  ticket: { size: [0.95, 0.02, 0.62], hands: 1, grip: { pos: [0, -0.1, 0.2], rot: [90, 0, 0] },
    make({ color = '#fff6c9', s = 1 } = {}) { const g = new T.Group(); box(g, 0.95 * s, 0.02, 0.62 * s, color, 0, 0.01, 0); box(g, 0.62 * s, 0.025, 0.08 * s, '#c0392b', 0, 0.025, -0.15 * s); return g } },
  ticketPad: { size: [0.7, 0.9, 0.12], hands: 1, grip: { pos: [0, -0.2, 0.3], rot: [-60, 0, 0] },
    make() { const g = new T.Group(); box(g, 0.7, 0.9, 0.1, '#3a3f47', 0, 0.45, 0); box(g, 0.6, 0.78, 0.03, '#fff6c9', 0, 0.45, 0.06); return g } },
  newspaper: { size: [1.2, 1.5, 0.06], hands: 2, grip: { pos: [0, -0.4, 0.4], rot: [0, 0, 0] },
    make({ head = 'TOWN GAZETTE' } = {}) { const g = new T.Group(), t = label(1.2, 1.5, (c, W, H) => { c.fillStyle = '#f2ecdc'; c.fillRect(0, 0, W, H); c.fillStyle = '#222'; c.font = '700 26px Georgia'; c.textAlign = 'center'; c.fillText(head, W / 2, 34); for (let y = 54; y < H - 10; y += 14) c.fillRect(14, y, W - 28, 5) })
      const m = new T.Mesh(new T.BoxGeometry(1.2, 1.5, 0.06), [mat('#e8e2d2'), mat('#e8e2d2'), mat('#e8e2d2'), mat('#e8e2d2'), new T.MeshStandardMaterial({ map: t, roughness: 0.9 }), new T.MeshStandardMaterial({ map: t, roughness: 0.9 })]); m.position.y = 0.75; m.castShadow = true; m.userData.tex = 'none'; g.add(m); return g } },
  torch: { size: [0.3, 0.3, 0.9], hands: 1, grip: { pos: [0, -0.05, 0.25], rot: [90, 0, 0] },
    make() { const g = new T.Group(); const b = cyl(g, 0.13, 0.13, 0.8, '#2b2f38', 0, 0.15, 0.1, 10); b.rotation.x = Math.PI / 2; const l = new T.Mesh(new T.CircleGeometry(0.14, 12), new T.MeshBasicMaterial({ color: '#fff6d0' })); l.position.set(0, 0.15, 0.51); g.add(l); return g } },
  cone: { size: [1.2, 1.6, 1.2], hands: 2, grip: { pos: [0, -0.6, 0.6], rot: [0, 0, 0] },
    make() { const g = new T.Group(); cyl(g, 0.08, 0.55, 1.5, '#f26b1d', 0, 0.85, 0, 18); cyl(g, 0.33, 0.4, 0.22, '#f4f4f4', 0, 0.95, 0, 18); box(g, 1.2, 0.12, 1.2, '#f26b1d', 0, 0.06, 0); return g } },
  packet: { size: [0.55, 0.7, 0.12], hands: 1, grip: { pos: [0, -0.2, 0.2], rot: [0, 0, 0] }, make() { const g = new T.Group(); box(g, 0.55, 0.7, 0.12, '#e8402c', 0, 0.35, 0); box(g, 0.4, 0.2, 0.13, '#ffd23a', 0, 0.4, 0); return g } },
  basketball: { size: [0.9, 0.9, 0.9], hands: 1, grip: { pos: [0, -0.5, 0.15], rot: [0, 0, 0] },
    make() { const g = new T.Group(), t = label(1, 0.5, (c, W, H) => { c.fillStyle = '#e8792c'; c.fillRect(0, 0, W, H); c.strokeStyle = '#3a1d0a'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, H / 2); c.lineTo(W, H / 2); for (const x of [W * 0.25, W * 0.75]) { c.moveTo(x, 0); c.lineTo(x, H) } c.stroke() }); const m = new T.Mesh(new T.SphereGeometry(0.45, 20, 14), new T.MeshStandardMaterial({ map: t, roughness: 0.7 })); m.position.y = 0.45; m.castShadow = true; m.userData.tex = 'none'; g.add(m); return g } },
  shoppingBag: { size: [0.9, 1.1, 0.5], hands: 1, grip: { pos: [0, -1.05, 0.05], rot: [0, 0, 0] }, make({ color = '#e8e3d8' } = {}) { const g = new T.Group(); box(g, 0.9, 1.0, 0.5, color, 0, 0.5, 0); box(g, 0.06, 0.3, 0.06, '#8a6a4a', -0.25, 1.1, 0); box(g, 0.06, 0.3, 0.06, '#8a6a4a', 0.25, 1.1, 0); return g } },
  photo: { size: [1.5, 1.18, 0.04], hands: 1, grip: { pos: [0, -0.3, 0.3], rot: [0, 180, 0] }, make({ map } = {}) { const g = new T.Group(); const m = new T.Mesh(new T.BoxGeometry(1.5, 1.18, 0.04), map ? [mat('#fff'), mat('#fff'), mat('#fff'), mat('#fff'), new T.MeshStandardMaterial({ map, roughness: 0.6 }), mat('#fff')] : mat('#fff')); m.position.y = 0.59; m.userData.tex = 'none'; g.add(m); return g } },
}

/** Build a catalog prop: a Group with userData.prop = its catalog entry (the stage and the validator read it). */
// Episode 003 (countries) and anything like it: flags, crowns, helmets, gold, boxes, bags, maps.
Object.assign(PROPS, {
  /** A flag on a pole, origin at the pole's foot. userData.wave(t) ripples the cloth (call each frame; deterministic). */
  flag: { size: [2.4, 4.8, 0.3], hands: 1, gripY: 1.7, grip: { pos: [0, -0.05, 0.2], rot: [100, 0, 0] },
    make({ color = '#3f7fe0', emblem = '#ffffff' } = {}) {
      const g = new T.Group(); cyl(g, 0.07, 0.07, 4.8, '#e8e4da', 0, 2.4, 0, 8); cyl(g, 0.13, 0.13, 0.12, '#d8b84a', 0, 4.86, 0, 10)
      const geo = new T.PlaneGeometry(2.2, 1.4, 10, 4); geo.translate(1.1, 0, 0)
      const cloth = new T.Mesh(geo, new T.MeshStandardMaterial({ color, side: T.DoubleSide, roughness: 0.85 })); cloth.position.set(0.07, 4.05, 0); cloth.castShadow = true; g.add(cloth)
      const star = new T.Mesh(new T.CircleGeometry(0.3, 5), new T.MeshStandardMaterial({ color: emblem, side: T.DoubleSide })); star.position.set(0.8, 0, 0.02); cloth.add(star)
      const base = geo.attributes.position.array.slice()
      g.userData.wave = (t, k = 1) => { const a = geo.attributes.position.array; for (let i = 0; i < a.length; i += 3) { const x = base[i]; a[i + 2] = Math.sin(t * 5 - x * 2.4) * 0.16 * (x / 2.2) * k } geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingBox(); geo.computeBoundingSphere(); star.position.z = 0.02 + Math.sin(t * 5 - 0.8 * 2.4) * 0.16 * 0.36 * k }
      return g } },
  // a tall flagpole for a yard (the country flag): grey pole, ball finial, a plain cloth that waves; userData.raise(k) runs
  // the cloth up the pole (0 = at the foot, 1 = at the top), userData.wave(t) as the small flag
  flagpole: { size: [4.8, 13, 0.7], hands: 2, grip: { pos: [0, -2, 0.5], rot: [0, 0, 0] },
    make({ color = '#3f7fe0', h = 13 } = {}) {
      const g = new T.Group(); cyl(g, 0.16, 0.2, h, '#a9adb3', 0, h / 2, 0, 12); const ball = new T.Mesh(new T.SphereGeometry(0.34, 16, 12), mat('#c9ccd2')); ball.position.y = h + 0.2; g.add(ball); cyl(g, 0.5, 0.6, 0.3, '#8f949b', 0, 0.15, 0, 12)
      const geo = new T.PlaneGeometry(4.4, 2.8, 12, 4); geo.translate(2.2, 0, 0)
      const cloth = new T.Mesh(geo, new T.MeshStandardMaterial({ color, side: T.DoubleSide, roughness: 0.85 })); cloth.position.set(0.18, h - 1.6, 0); cloth.castShadow = true; g.add(cloth)
      const base = geo.attributes.position.array.slice()
      g.userData.raise = (k) => { cloth.position.y = 1.8 + (h - 1.6 - 1.8) * Math.max(0, Math.min(1, k)) }
      g.userData.setColor = (c) => cloth.material.color.set(c)
      g.userData.wave = (t, k = 1) => { const a = geo.attributes.position.array; for (let i = 0; i < a.length; i += 3) { const x = base[i]; a[i + 2] = Math.sin(t * 4 - x * 1.4) * 0.28 * (x / 4.4) * k } geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingBox(); geo.computeBoundingSphere() }
      return g } },
  crown: { size: [1.3, 0.7, 1.3], hands: 1, grip: { pos: [0, -0.1, 0.4], rot: [0, 0, 0] }, wear: { pos: [0, 0.3, 0], rot: [0, 0, 0] },
    make({ color = '#f2c230' } = {}) { const g = new T.Group(); cyl(g, 0.62, 0.62, 0.32, color, 0, 0.16, 0, 20); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, p = new T.Mesh(new T.ConeGeometry(0.16, 0.42, 4), mat(color)); p.position.set(Math.sin(a) * 0.55, 0.5, Math.cos(a) * 0.55); g.add(p) } return g } },
  saucepan: { size: [1.3, 0.6, 2.0], hands: 1, grip: { pos: [0, -0.1, 0.4], rot: [0, 0, 0] }, wear: { pos: [0, 0.5, 0], rot: [0, 0, 0] },
    make({ color = '#b9c2cc' } = {}) { const g = new T.Group(); cyl(g, 0.66, 0.66, 0.5, color, 0, 0.25, 0, 20); box(g, 0.16, 0.08, 1.1, '#22242c', 0, 0.42, -1.1); return g } },
  helmet: { size: [1.4, 0.6, 1.4], hands: 1, grip: { pos: [0, -0.1, 0.4], rot: [0, 0, 0] }, wear: { pos: [0, 0.45, 0], rot: [0, 0, 0] },
    make({ color = '#3f7fe0' } = {}) { const g = new T.Group(); const d = new T.Mesh(new T.SphereGeometry(0.7, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(color)); d.castShadow = true; g.add(d); return g } },
  megaphone: { size: [0.6, 0.6, 1.2], hands: 1, grip: { pos: [0, -0.1, 0.2], rot: [90, 0, 0] },
    make() { const g = new T.Group(); const c = new T.Mesh(new T.CylinderGeometry(0.34, 0.12, 1.0, 16, 1, true), new T.MeshStandardMaterial({ color: '#f4f1e8', side: T.DoubleSide })); c.rotation.x = Math.PI / 2; c.position.set(0, 0.3, 0.5); g.add(c); box(g, 0.14, 0.34, 0.14, '#d8433b', 0, 0.12, 0.1); return g } },
  clipboard: { size: [1.0, 1.3, 0.08], hands: 1, grip: { pos: [0, -0.3, 0.3], rot: [-70, 0, 0] },
    make({ draw } = {}) { const g = new T.Group(); box(g, 1.0, 1.3, 0.06, '#8a5a3a', 0, 0.65, 0); const t = label(0.9, 1.1, draw ?? ((c, W, H) => { c.fillStyle = '#f2ecdc'; c.fillRect(0, 0, W, H) })); const pg = new T.Mesh(new T.PlaneGeometry(0.88, 1.08), new T.MeshStandardMaterial({ map: t, roughness: 0.9 })); pg.position.set(0, 0.6, 0.035); g.add(pg); box(g, 0.4, 0.1, 0.1, '#c9ced6', 0, 1.22, 0.04); return g } },
  goldBar: { size: [0.7, 0.3, 0.4], hands: 1, grip: { pos: [0, -0.05, 0.28], rot: [90, 0, 0] },
    make() { const g = new T.Group(); const b = box(g, 0.7, 0.3, 0.4, '#f2c230', 0, 0.15, 0); b.material = new T.MeshStandardMaterial({ color: '#f2c230', metalness: 0.6, roughness: 0.3 }); return g } },
  crate: { size: [2.0, 1.4, 1.4], hands: 2, grip: { pos: [0, -0.3, 0.9], rot: [0, 0, 0] },
    make({ gold = true } = {}) { const g = new T.Group(); box(g, 2.0, 1.2, 1.4, '#9a6b3e', 0, 0.6, 0); for (const x of [-0.95, 0.95]) box(g, 0.1, 1.22, 1.42, '#7a5230', x, 0.6, 0); if (gold) for (let i = 0; i < 6; i++) { const b = box(g, 0.5, 0.22, 0.3, '#f2c230', -0.6 + (i % 3) * 0.6, 1.3, -0.3 + Math.floor(i / 3) * 0.6); b.material = new T.MeshStandardMaterial({ color: '#f2c230', metalness: 0.6, roughness: 0.3 }) } return g } },
  cardboard: { size: [1.6, 1.2, 1.6], hands: 2, grip: { pos: [0, -0.3, 0.85], rot: [0, 0, 0] },
    make() { const g = new T.Group(); box(g, 1.6, 1.2, 1.6, '#c9a26b', 0, 0.6, 0); box(g, 1.62, 0.08, 0.3, '#d9b47a', 0, 1.2, 0); return g } },
  binoculars: { size: [0.8, 0.4, 0.5], hands: 2, grip: { pos: [0, -0.05, 0.25], rot: [90, 0, 0] },
    make() { const g = new T.Group(); for (const x of [-0.2, 0.2]) { const c = cyl(g, 0.14, 0.16, 0.5, '#22242c', x, 0.2, 0, 12); c.rotation.x = Math.PI / 2 } box(g, 0.3, 0.1, 0.2, '#22242c', 0, 0.2, 0); return g } },
  takeawayBag: { size: [0.9, 1.1, 0.6], hands: 1, grip: { pos: [0, -0.1, 0.2], rot: [0, 0, 0] },
    make() { const g = new T.Group(); box(g, 0.9, 0.9, 0.6, '#f4f1e8', 0, 0.45, 0); box(g, 0.5, 0.3, 0.62, '#d8433b', 0, 0.55, 0); box(g, 0.08, 0.3, 0.08, '#c9a26b', -0.2, 1.0, 0); box(g, 0.08, 0.3, 0.08, '#c9a26b', 0.2, 1.0, 0); return g } },
  letter: { size: [0.9, 1.2, 0.03], hands: 1, grip: { pos: [0, -0.3, 0.3], rot: [-70, 0, 0] },
    make({ draw } = {}) { const g = new T.Group(), t = label(0.9, 1.2, draw ?? ((c, W, H) => { c.fillStyle = '#fbf8f0'; c.fillRect(0, 0, W, H) })); const m = new T.Mesh(new T.BoxGeometry(0.9, 1.2, 0.03), [mat('#eee'), mat('#eee'), mat('#eee'), mat('#eee'), new T.MeshStandardMaterial({ map: t }), mat('#eee')]); m.position.y = 0.6; g.add(m); return g } },
  /** A birthday cake with 18 candles; userData.lit(on) lights or blows them out. */
  cake: { size: [1.5, 1.3, 1.5], hands: 2, grip: { pos: [0, -0.25, 0.95], rot: [0, 0, 0] },
    make() { const g = new T.Group(); cyl(g, 0.72, 0.72, 0.5, '#f4e6d4', 0, 0.25, 0, 24); cyl(g, 0.74, 0.74, 0.08, '#e27ab4', 0, 0.5, 0, 24); cyl(g, 0.8, 0.8, 0.06, '#f4f4f0', 0, 0.03, 0, 24)
      const flames = []; for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2, rr = i % 2 ? 0.55 : 0.36; cyl(g, 0.035, 0.035, 0.32, ['#3f7fe0', '#f2c230', '#e0563a'][i % 3], Math.sin(a) * rr, 0.7, Math.cos(a) * rr, 6); const f = new T.Mesh(new T.SphereGeometry(0.05, 6, 5), new T.MeshBasicMaterial({ color: '#ffd27a' })); f.scale.y = 1.6; f.position.set(Math.sin(a) * rr, 0.92, Math.cos(a) * rr); f.userData.tex = 'none'; g.add(f); flames.push(f) }
      g.userData.lit = (on) => { for (const f of flames) f.visible = on }; return g } },
  miniFlag: { size: [0.9, 1.7, 0.1], hands: 1, gripY: 0.5, grip: { pos: [0, -0.05, 0.18], rot: [100, 0, 0] },
    make({ color = '#3f7fe0' } = {}) { const g = new T.Group(); cyl(g, 0.03, 0.03, 1.7, '#e8e4da', 0, 0.85, 0, 6); const c = box(g, 0.8, 0.5, 0.02, color, 0.42, 1.42, 0); c.castShadow = false; return g } },
  coin: { size: [0.3, 0.06, 0.3], hands: 1, grip: { pos: [0, -0.05, 0.2], rot: [90, 0, 0] },
    make() { const g = new T.Group(); const c = cyl(g, 0.15, 0.15, 0.05, '#f2c230', 0, 0.03, 0, 14); c.material = new T.MeshStandardMaterial({ color: '#f2c230', metalness: 0.6, roughness: 0.3 }); return g } },
  wallet: { size: [0.7, 0.1, 0.5], hands: 1, grip: { pos: [0, -0.05, 0.25], rot: [90, 0, 0] },
    make() { const g = new T.Group(); box(g, 0.7, 0.1, 0.5, '#5a3d28', 0, 0.05, 0); return g } },
})

export function prop(kind, opts = {}) {
  const spec = PROPS[kind]; if (!spec) throw new Error(`prop: unknown "${kind}". Known: ${Object.keys(PROPS).join(', ')}`)
  const g = spec.make(opts); g.userData.prop = { kind, ...spec }; g.userData.carried = true; g.name = opts.name ?? kind
  g.traverse((o) => { if (o.isMesh) o.userData.tex ??= 'none' })
  return g
}
