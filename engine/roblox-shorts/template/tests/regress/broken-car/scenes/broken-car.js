import { setThree, T, loadFonts, direct, stage, world, vehicle, townSet, lighting, prop, D } from '../../../../lib/blocky/index.js'
import { cast } from '../../_cast.js'
const suburb = (scene) => { const w = world({ kind: 'suburb', theme: 'sunny', seed: 214 }); scene.add(w.root); scene.fog = w.fog; return w }
export default {
  persistent: true,
  async create({ THREE, scene }) {
    setThree(THREE); await loadFonts(); const w = suburb(scene); w.clearCars(5.6, -26, 12)
    const car = vehicle('sedan', '#3f6fb5'); car.position.set(5.6, 0, -26); car.rotation.y = D(-24); scene.add(car)   // the episode 002 car
    const P = cast(scene); return { w, me: P.me() }
  },
  update(env) { const { state: X } = env, d = direct(env, [X.me]); d.show(X.me, 0.9, 0, -21.6, 15, 'neutral'); d.cam([-6, 4.2, -16], [4, 2.2, -25], 46); d.done() },
}
