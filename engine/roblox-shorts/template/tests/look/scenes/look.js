// Look test (v2): the suburb-scale country town in the overcast light, framed like Colin's four reference stills,
// plus a street-level view and the whole-town map. One shot per 2-second beat.
import { setThree, T, Classic, someone, loadFonts, direct, stage, countryTown, territory, halfDisc, mapView, lighting } from '../../../lib/blocky/index.js'
import { RING, PAVE } from '../../../lib/blocky/country-town.js'
export default {
  persistent: true,
  async create(env) {
    const { THREE, scene, camera } = env; setThree(THREE); await loadFonts()
    camera.userData.clip = [0.3, 3200]
    const town = countryTown({ seed: 31, specials: { '0e0': 'none', '0e1': 'petrol', '0e2': 'takeaway', '2w4': 'supermarket', '2w5': 'none', '2w7': 'garden' }, bare: ['1w5', '1w4', '1e5'] })
    scene.add(town.root); scene.fog = town.fog
    const terr = territory(town), L = lighting(scene, { world: town })
    const lot = town.lot, ME = lot('1w5'), SUP = lot('2w4')
    const W = (Lt, lx, lz) => [Lt.front + Lt.side * lz, Lt.cz - Lt.side * lx]
    // a patchwork of countries, as in reference frame 1
    terr.claim('1w5', 'blue', -1)
    for (const id of ['1e5', '1e4', '1e3', '2w3', '2w4', '2w5', '2w6', '1e6', '1e7', '2w7', '2w2', '1e2']) terr.claim(id, 'red', -1)
    for (const id of ['1w1', '1w2']) terr.claim(id, 'teal', -1)
    for (const id of ['0e3', '0e4']) terr.claim(id, 'purple', -1)
    for (const id of ['1w3']) terr.claim(id, 'green', -1)
    terr.area('rbE', [0, 0, 0, 0], halfDisc(RING + PAVE, false), [0, 0.42, -156]); terr.claim('rbE', 'blue', -1)
    const me = Classic({ name: 'me', skin: '#e2bb98', top: { kind: 'hoodie', color: '#e0a43a' }, pants: { kind: 'plain', color: '#22242c' }, hair: { style: 'messy', color: '#5a3622' }, seed: 401 })
    const dale = Classic({ name: 'dale', skin: '#e2bb98', top: { kind: 'tee', color: '#c0322c' }, pants: { kind: 'plain', color: '#22242c' }, hair: { style: 'swept', color: '#22201e' }, seed: 402 })
    for (const c of [me, dale]) scene.add(c.root)
    const S = stage(env)
    const meAt = [ME.front - 7, ME.cz + 2], daleAt = W(SUP, -20, 5)
    S.actor(me, { at: meAt, yaw: 90 }); const D2 = S.actor(dale, { at: daleAt, yaw: 90 }); D2.gesture('crossed', { at: 0, dur: 20 })
    const pole = S.prop('flagpole', { id: 'pole', color: '#3f7fe0', on: [ME.front - 12, ME.cz - 5] })
    const redPole = S.prop('flagpole', { id: 'redPole', color: '#e0563a', on: SUP.flagAt })
    return { S, L, terr, town, cast: [me, dale], meAt, daleAt, ME, SUP, pole, redPole }
  },
  update(env) {
    const { state: X, globalT: t } = env, d = direct(env, X.cast)
    X.S.apply(d, t); X.terr.apply(t, { map: t >= 10 }); X.town.tick(t); X.pole.obj.userData.wave?.(t); X.redPole.obj.userData.wave?.(t)
    const k = Math.floor(t / 2), [mx, mz] = X.meAt, [dx, dz] = X.daleAt
    const at = [[-20, 0, -40], [mx, 0, mz], [0, 0, -156], [dx, 0, dz], [mx, 0, mz], [0, 0, -230]][Math.min(5, k)]
    X.L.set('suburb', { at, camera: env.camera, map: k === 5, shadowBox: [140, 34, 60, 40, 60, 400][Math.min(5, k)] })
    if (k === 0) d.camFree([-95, 70, 45], [-5, 0, -60], 46)
    else if (k === 1) d.camFree([mx + 11, 4.2, mz - 0.8], [mx, 3.7, mz - 0.4], 44)
    else if (k === 2) d.camFree([0, 95, -155.9], [0, 0, -156], 46)
    else if (k === 3) d.camFree([dx + 14, 3.4, dz + 2], [dx, 5.6, dz], 52)
    else if (k === 4) d.camFree([mx + 30, 4, mz - 50], [mx + 5, 3, mz], 50)
    else mapView(d, [40, -230], { h: 1050 })
    d.allowEmpty(); d.done()
  },
}
