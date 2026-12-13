import { setThree, T, loadFonts, direct, stage, world, vehicle, townSet, lighting, prop, D } from '../../../../lib/blocky/index.js'
import { cast } from '../../_cast.js'
const suburb = (scene) => { const w = world({ kind: 'suburb', theme: 'sunny', seed: 214 }); scene.add(w.root); scene.fog = w.fog; return w }
// the old hold(): the sandwich copied to a point beside the torso while grandpa walks, not attached to the hand
export default {
  persistent: true,
  async create({ THREE, scene }) {
    setThree(THREE); await loadFonts(); const w = suburb(scene), P = cast(scene)
    const s = prop('sandwich'); scene.add(s); return { w, g: P.gramps(), s }
  },
  update(env) {
    const { state: X, globalT: t } = env, d = direct(env, [X.g])
    d.walk(X.g, 0.8, 0, -4 - t * 2.2, 180, 'neutral', 2.2)
    X.g.root.updateMatrixWorld(true); const p = X.g.root.localToWorld(new T.Vector3(0.9, 2.6, 0.9)); X.s.position.copy(p)
    d.cam([10, 4.6, -10], [0.8, 3.2, -10], 52); d.done()
  },
}
