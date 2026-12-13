// Regression 4: grandpa picks a sandwich up off the counter, carries it, hands it over (both hands meet), I eat it.
// Pass: no floating, no hand-snap, no detachment, no handover gap, the prop always supported.
import { setThree, T, Classic, loadFonts, direct, stage, townSet, lighting } from '../../../../lib/blocky/index.js'

export default {
  persistent: true,
  async create(env) {
    const { THREE, scene } = env
    setThree(THREE); await loadFonts()
    const k = townSet('kitchen', { at: [0, 0, 0] }); scene.add(k.root)
    const L = lighting(scene); scene.background = new T.Color('#2a2622')
    const C = (o) => { const c = Classic(o); scene.add(c.root); return c }
    const gramps = C({ name: 'gramps', skin: '#e0b58f', top: { kind: 'cardigan', color: '#7a8a6a' }, pants: { kind: 'plain', color: '#5a5048' }, hair: { style: 'none' }, seed: 501 })
    gramps.wear?.('moustache', '#d8d8d8')
    const me = C({ name: 'me', skin: '#e2bb98', top: { kind: 'hoodie', color: '#e0a43a' }, pants: { kind: 'jeans' }, hair: { style: 'spiky_up', color: '#3a2618' }, seed: 401 })
    const S = stage(env)
    const sand = S.prop('sandwich', { id: 'sandwich', on: k.counter.slot(1) })
    const slot = k.counter.slot(1)
    const G = S.actor(gramps, { at: [slot[0], -5.2], yaw: 180 })
    const M = S.actor(me, { at: [7, -3.5], yaw: -90 })
    G.at(0.8).pickUp(sand, { hand: 'R' }).turnTo([4, -4.5]).wait(0.3)
    M.at(2.2).approach(G)
    G.at(5.0).give(sand, M)
    M.eat(sand, { bites: 2 })
    return { S, L, cast: [gramps, me], k, G, M }
  },
  update(env) {
    const { state: X, globalT: t } = env
    const d = direct(env, X.cast)
    X.S.apply(d, t)
    X.L.set('interior', { at: [0, 0, -2], camera: env.camera })
    // frame the two of them, from the room's open side: a wide, then a two-shot of the handover
    const g = X.G.stateAt(t), m = X.M.stateAt(t), mx = t < 6.2 ? -1.0 : (g.x + m.x) / 2, mz = t < 6.2 ? -5.2 : (g.z + m.z) / 2
    if (t < 6.2) d.cam([mx + 1, 6.4, mz + 17], [mx, 3.0, mz], 50)
    else d.cam([mx + 1.2, 4.8, mz + 10.5], [mx, 3.4, mz], 42)
    d.done()
  },
}
