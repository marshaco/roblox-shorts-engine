// Regression: I carry a flag in both hands to the neighbour's lawn, plant it, the lawn floods blue; Map View at the end.
import { setThree, T, Classic, loadFonts, direct, stage, countryTown, territory, mapView, lighting, RAIL_X } from '../../../../lib/blocky/index.js'
export default {
  persistent: true,
  async create(env) {
    const { THREE, scene } = env; setThree(THREE); await loadFonts()
    const town = countryTown({ seed: 31, specials: { '1e9': 'petrol', '1e10': 'takeaway', '2w4': 'supermarket', '2w5': 'none', '2w7': 'garden' } }); scene.add(town.root); scene.fog = town.fog
    const terr = territory(town), L = lighting(scene, { world: town })
    const mine = town.lot('1w6'), next = town.lot('1w7')
    terr.claim(mine.id, 'blue', -1); terr.claim('1e6', 'red', -1); terr.claim('1e7', 'red', -1)
    const me = Classic({ name: 'me', skin: '#e2bb98', top: { kind: 'hoodie', color: '#e0a43a' }, pants: { kind: 'jeans' }, hair: { style: 'pompadour', color: '#3a2618' }, seed: 401 }); scene.add(me.root)
    town.ports([-80, -100, -120]); town.factories([-95, -150])
    const S = stage(env), flag = S.prop('flag', { id: 'flag', color: '#3f7fe0' })
    const M = S.actor(me, { at: [mine.ax - 7.5, mine.cz], yaw: 0 })
    M.hold(flag, 'R', { at: 0 }).at(0.4).walkTo([next.flagAt[0] + 1.6, next.flagAt[1] - 1.2]).plant(flag, next.flagAt, { onPlace: (tc) => terr.claim(next.id, 'blue', tc, next.flagAt) })
    return { S, L, terr, cast: [me], M, flag, next, town }
  },
  update(env) {
    const { state: X, globalT: t } = env, d = direct(env, X.cast)
    X.S.apply(d, t); X.terr.apply(t); X.town.tick(t); X.town.trainAt([[RAIL_X, 180], [RAIL_X, -300]], t * 6); X.flag.obj.userData.wave?.(t)
    X.L.set('day', { at: [X.next.front, 0, X.next.cz], camera: env.camera, map: t >= 15 && t < 16.5 })
    const m = X.M.stateAt(t)
    if (t < 15) d.cam([m.x - 9, 5, m.z - 9], [m.x, 2.6, m.z], 50)
    else if (t < 16.5) mapView(d, [0, -230], { h: 520, u: (t - 15) / 3 })
    else d.camFree([150, 40, -200], [189, 2, -260], 50)
    d.done()
  },
}
