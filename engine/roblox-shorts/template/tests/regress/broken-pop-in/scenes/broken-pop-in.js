import { setThree, T, loadFonts, direct, stage, world, vehicle, townSet, lighting, prop, D } from '../../../../lib/blocky/index.js'
import { cast } from '../../_cast.js'
const suburb = (scene) => { const w = world({ kind: 'suburb', theme: 'sunny', seed: 214 }); scene.add(w.root); scene.fog = w.fog; return w }
// the old per-frame style: the officer shown only from 2 s, standing in the middle of a continuous shot
export default {
  persistent: true,
  async create({ THREE, scene }) { setThree(THREE); await loadFonts(); const w = suburb(scene), P = cast(scene); return { w, me: P.me(), cop: P.cop() } },
  update(env) {
    const { state: X, globalT: t } = env, d = direct(env, [X.me, X.cop])
    d.show(X.me, 0.8, 0, -10, 180, 'neutral'); if (t >= 2) d.show(X.cop, 0.8, 0, -6.8, 180, 'neutral')
    d.cam([9, 4.6, -6], [0.8, 3.4, -8.5], 50); d.done()
  },
}
