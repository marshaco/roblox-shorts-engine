import { setThree, T, loadFonts, direct, stage, world, vehicle, townSet, lighting, prop, D } from '../../../../lib/blocky/index.js'
import { cast } from '../../_cast.js'
const suburb = (scene) => { const w = world({ kind: 'suburb', theme: 'sunny', seed: 214 }); scene.add(w.root); scene.fog = w.fog; return w }
// a per-shot position formula that restarts at 3 s while the camera does not cut
export default {
  persistent: true,
  async create({ THREE, scene }) { setThree(THREE); await loadFonts(); const w = suburb(scene), P = cast(scene); return { w, me: P.me() } },
  update(env) {
    const { state: X, globalT: t } = env, d = direct(env, [X.me]), u = t < 3 ? t : t - 3
    d.walk(X.me, 0.8, 0, -4 - u * 2.2, 180, 'neutral', 2.2)
    d.cam([12, 5, -8], [0.8, 3.2, -8], 56); d.done()
  },
}
