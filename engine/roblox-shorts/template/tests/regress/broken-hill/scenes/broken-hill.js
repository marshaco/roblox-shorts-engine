import { setThree, T, loadFonts, direct, stage, world, vehicle, townSet, lighting, prop, D } from '../../../../lib/blocky/index.js'
import { cast } from '../../_cast.js'
const suburb = (scene) => { const w = world({ kind: 'suburb', theme: 'sunny', seed: 214 }); scene.add(w.root); scene.fog = w.fog; return w }
export default {
  persistent: true,
  async create({ THREE, scene }) {
    setThree(THREE); await loadFonts(); const w = suburb(scene); scene.updateMatrixWorld(true)
    let c = null; w.root.traverse((o) => { if (!c && o.userData.building) { const q = new T.Box3().setFromObject(o).getCenter(new T.Vector3()); if (q.z < -10 && q.z > -60) c = q } })
    const hill = new T.Mesh(new T.SphereGeometry(16, 24, 16), new T.MeshStandardMaterial({ color: '#5e9a46' })); hill.scale.set(1, 0.45, 1); hill.position.set(c.x, 0, c.z); hill.userData.hill = true; w.root.add(hill)
    const P = cast(scene); return { w, me: P.me(), c }
  },
  update(env) { const { state: X } = env, d = direct(env, [X.me]); d.show(X.me, 1, 0, -8, 180, 'neutral'); d.cam([10.5, 26, X.c.z + 46], [X.c.x, 2, X.c.z], 46); d.allowEmpty(); d.done() },
}
