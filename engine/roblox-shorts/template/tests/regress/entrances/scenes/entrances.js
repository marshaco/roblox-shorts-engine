// Regression 6: four ways in and out, none of them a pop. The officer steps out through the station door (unseen
// behind it until it opens); a car drives in from out of frame and Dale gets out of it; I walk in from the frame edge;
// at the end the officer walks out of frame. Pass: no pop-in / pop-out / jump.
import { setThree, T, loadFonts, direct, stage, world, vehicle, townSet, lighting, D } from '../../../../lib/blocky/index.js'
import { cast } from '../../_cast.js'
export default {
  persistent: true,
  async create(env) {
    const { THREE, scene } = env; setThree(THREE); await loadFonts()
    const st = townSet('station', { at: [0, 0, 0] }); scene.add(st.root)
    const road = new T.Mesh(new T.BoxGeometry(80, 0.2, 14), new T.MeshStandardMaterial({ color: '#a3a8b0' })); road.position.set(0, -0.2, 23); road.receiveShadow = true; scene.add(road)
    const grass = new T.Mesh(new T.BoxGeometry(200, 0.2, 200), new T.MeshStandardMaterial({ color: '#5e9a46' })); grass.position.set(0, -0.31, 0); scene.add(grass)
    const L = lighting(scene); scene.background = new T.Color('#9cc8ee')
    const P = cast(scene), me = P.me(), cop = P.cop(), dale = P.dale()
    const S = stage(env)
    const door = S.door(st.door.obj, { open: 95 })
    const car = S.vehicle(vehicle('sedan', '#3f6fb5'), { at: [-60, 21], yaw: 90 })
    car.at(3.0).driveTo([4, 21], { speed: 10 })
    const C = S.actor(cop, { at: [0, -2.2], yaw: 0 })       // inside, behind the closed door
    C.at(0.6).openDoor(door).walkTo([2.5, 8]).wait(5.5).walkTo([30, 9], { speed: 2.6 })
    const Dl = S.actor(dale, { inCar: car })
    Dl.at(8.0).getOut(car).walkTo([-3, 10])
    const M = S.actor(me, { at: [-26, 12], yaw: 90 })
    M.at(5.0).walkTo([-1, 12])
    return { S, L, cast: [me, cop, dale] }
  },
  update(env) {
    const { state: X, globalT: t } = env, d = direct(env, X.cast)
    X.S.apply(d, t); X.L.set('day', { at: [0, 0, 8], camera: env.camera })
    d.cam([2, 6.5, 40], [0, 3.6, 6], 44); d.allowEmpty()
    d.done()
  },
}
