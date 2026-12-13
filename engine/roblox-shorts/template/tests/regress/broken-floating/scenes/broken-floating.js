import { setThree, T, loadFonts, direct, stage, world, vehicle, townSet, lighting, prop, D } from '../../../../lib/blocky/index.js'
import { cast } from '../../_cast.js'
const suburb = (scene) => { const w = world({ kind: 'suburb', theme: 'sunny', seed: 214 }); scene.add(w.root); scene.fog = w.fog; return w }
export default {
  persistent: true,
  async create(env) {
    const { THREE, scene } = env; setThree(THREE); await loadFonts()
    const k = townSet('kitchen', { at: [0, 0, 0] }); scene.add(k.root); const L = lighting(scene)
    const P = cast(scene), me = P.me(), S = stage(env); S.actor(me, { at: [2, -3], yaw: 180 })
    const s = k.counter.slot(2); S.prop('sandwich', { on: [s[0], s[1] + 1.4, s[2]] })   // 1.4 above the counter: too far to snap
    return { S, L, cast: [me] }
  },
  update(env) { const { state: X, globalT: t } = env, d = direct(env, X.cast); X.S.apply(d, t); X.L.set('interior', { at: [0, 0, -3], camera: env.camera }); d.cam([1, 5, 8], [-2, 3.4, -6], 46); d.done() },
}
