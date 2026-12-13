// Regression 1: a sedan parked against the near kerb at the catalogue scale, a person beside it for scale; a second car
// drives in and parks behind it. Pass: no 'scale' or 'parking' findings, all four wheels on the road.
import { setThree, T, loadFonts, direct, stage, world, vehicle, townSet, lighting, D } from '../../../../lib/blocky/index.js'
import { cast } from '../../_cast.js'
export default {
  persistent: true,
  async create(env) {
    const { THREE, scene } = env; setThree(THREE); await loadFonts()
    const w = world({ kind: 'suburb', theme: 'sunny', seed: 214 }); scene.add(w.root); scene.fog = w.fog
    w.clearCars(6, -30, 22)
    const P = cast(scene), me = P.me()
    const S = stage(env)
    const car = S.vehicle(vehicle('sedan', '#3f6fb5'), { park: { street: 'main', z: -26, side: 'near' } })
    const van = S.vehicle(vehicle('hatch', '#d8433b'), { at: [7.6, -110] })
    van.at(1.0).arrive({ from: [7.6, -110], park: { street: 'main', z: -37, side: 'near' }, speed: 11 })
    S.actor(me, { at: [1.6, -24.5], yaw: 90 })
    return { S, cast: [me], w }
  },
  update(env) {
    const { state: X, globalT: t } = env, d = direct(env, X.cast)
    X.S.apply(d, t); X.w.mood('day', [4, 0, -28])
    if (t < 4.5) d.cam([-7.5, 4.2, -18], [4.6, 2.2, -28], 46)
    else d.cam([-3.5, 7.5, -45], [5, 1.2, -31], 44)
    d.done()
  },
}
