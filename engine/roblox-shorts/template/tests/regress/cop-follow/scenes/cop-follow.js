// Regression 2: I walk down the pavement; the officer walks in from out of frame behind me and follows me, a steady
// 3.2 studs back, matching my pace. One continuous tracking shot. Pass: no pop-in, no jump, no rotation snap.
import { setThree, T, loadFonts, direct, stage, world, vehicle, townSet, lighting, D } from '../../../../lib/blocky/index.js'
import { cast } from '../../_cast.js'
export default {
  persistent: true,
  async create(env) {
    const { THREE, scene } = env; setThree(THREE); await loadFonts()
    const w = world({ kind: 'suburb', theme: 'sunny', seed: 214 }); scene.add(w.root); scene.fog = w.fog
    const P = cast(scene), me = P.me(), cop = P.cop()
    const S = stage(env)
    const M = S.actor(me, { at: [0.8, -4], yaw: 180 }), C = S.actor(cop, { exist: false })
    M.at(0.6).walkTo([0.8, -46], { speed: 2.2 })
    C.at(1.2).enter({ from: [0.4, 12], to: [0.4, 2], speed: 4.6 }).follow(M, { dist: 3.2, speed: 4.6 })
    return { S, cast: [me, cop], w, M }
  },
  update(env) {
    const { state: X, globalT: t } = env, d = direct(env, X.cast)
    X.S.apply(d, t); X.w.mood('day', [0, 0, -20])
    const m = X.M.stateAt(t)
    d.cam([13, 5.0, m.z + 2.0], [0.6, 3.2, m.z + 2.0], 50)   // a side-on track that keeps pace with me
    d.done()
  },
}
