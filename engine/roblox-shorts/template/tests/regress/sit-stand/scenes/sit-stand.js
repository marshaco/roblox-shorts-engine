// Regression 5: walk up to a park bench, turn, sit, sit a while, stand up, walk on. Pass: no jump, vertical step or
// rotation snap anywhere in the sequence.
import { setThree, T, loadFonts, direct, stage, world, vehicle, townSet, lighting, D } from '../../../../lib/blocky/index.js'
import { cast } from '../../_cast.js'
export default {
  persistent: true,
  async create(env) {
    const { THREE, scene } = env; setThree(THREE); await loadFonts()
    const p = townSet('park', { at: [0, 0, 0] }); scene.add(p.root)
    const L = lighting(scene); scene.background = new T.Color('#9cc8ee')
    const P = cast(scene), me = P.me()
    const S = stage(env)
    const M = S.actor(me, { at: [-8, 3], yaw: 200 })
    M.at(0.5).sit(p.seats[0]).wait(2.2).stand().walkTo([-9, -16])
    return { S, L, cast: [me], M }
  },
  update(env) {
    const { state: X, globalT: t } = env, d = direct(env, X.cast)
    X.S.apply(d, t); X.L.set('day', { at: [-12, 0, -4], camera: env.camera })
    d.cam([-3.5, 5.0, -0.5], [-14, 2.4, -5], 48)
    d.done()
  },
}
