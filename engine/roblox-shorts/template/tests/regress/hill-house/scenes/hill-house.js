// Regression 3: a backdrop hill dropped right through a house. The terrain pass must move or shrink it so that no
// building and hill intersect (logged as an auto-correction). Pass: no 'terrain' finding; a correction in the log.
import { setThree, T, loadFonts, direct, stage, world, vehicle, townSet, lighting, D } from '../../../../lib/blocky/index.js'
import { cast } from '../../_cast.js'
export default {
  persistent: true,
  async create(env) {
    const { THREE, scene } = env; setThree(THREE); await loadFonts()
    const w = world({ kind: 'suburb', theme: 'sunny', seed: 214 }); scene.add(w.root); scene.fog = w.fog
    scene.updateMatrixWorld(true)
    let house = null; w.root.traverse((o) => { if (!house && o.userData.building) { const b = new T.Box3().setFromObject(o), c = b.getCenter(new T.Vector3()); if (c.z < -10 && c.z > -60) house = { o, b, c } } })
    const hill = new T.Mesh(new T.SphereGeometry(16, 24, 16), new T.MeshStandardMaterial({ color: '#5e9a46' })); hill.scale.set(1, 0.45, 1)
    hill.position.set(house.c.x + (house.c.x > 10 ? 8 : -8), 0, house.c.z); hill.userData.hill = true; w.root.add(hill)
    const P = cast(scene), me = P.me()
    const S = stage(env); S.actor(me, { at: [1, -8], yaw: 180 })
    return { S, cast: [me], w, house, hill }
  },
  update(env) {
    const { state: X, globalT: t } = env, d = direct(env, X.cast)
    X.S.apply(d, t); X.w.mood('day', [X.house.c.x, 0, X.house.c.z])
    const c = X.house.c; d.cam([10.5, 26, c.z + 46], [c.x, 2, c.z], 46); d.allowEmpty()
    d.done()
  },
}
