// Protagonist candidates in identical shots: 0-1 s the line-up, then each one full-body and face (1 s each).
import { setThree, T, Classic, loadFonts, direct, stage, world, lighting } from '../../../../lib/blocky/index.js'
export const VARIANTS = [
  { name: 'A', label: 'A  spiky (ep 002)', o: { skin: '#e2bb98', top: { kind: 'hoodie', color: '#e0a43a' }, pants: { kind: 'jeans' }, hair: { style: 'spiky_up', color: '#3a2618' }, seed: 401 } },
  { name: 'B', label: 'B  quiff', o: { skin: '#e2bb98', top: { kind: 'hoodie', color: '#e0a43a' }, pants: { kind: 'jeans' }, hair: { style: 'pompadour', color: '#3a2618' }, seed: 401 } },
  { name: 'C', label: 'C  headphones', o: { skin: '#e2bb98', top: { kind: 'zip', color: '#2f9c8f' }, pants: { kind: 'plain', color: '#2b3040' }, hair: { style: 'parted_bangs', color: '#5a3a22' }, seed: 401 }, wear: [['headphones', '#22242c']] },
  { name: 'D', label: 'D  bucket hat', o: { skin: '#e2bb98', top: { kind: 'tee', color: '#f4f1e8' }, pants: { kind: 'jeans' }, hair: { style: 'none' }, seed: 401 }, wear: [['bucket', '#d9a331']] },
]
export default {
  persistent: true,
  async create(env) {
    const { THREE, scene } = env; setThree(THREE); await loadFonts()
    const w = world({ kind: 'suburb', theme: 'sunny', seed: 214 }); scene.add(w.root); scene.fog = w.fog
    const S = stage(env), cast = []
    VARIANTS.forEach((v, i) => { const c = Classic({ name: v.name, ...v.o }); for (const [k, col] of v.wear ?? []) c.wear(k, col); scene.add(c.root); cast.push(c); S.actor(c, { at: [-2.4 + i * 1.6 * 2, -8], yaw: 0 }) })
    return { S, w, cast }
  },
  update(env) {
    const { state: X, globalT: t } = env, d = direct(env, X.cast)
    X.S.apply(d, t); X.w.mood('day', [0, 0, -8])
    const k = Math.floor(t), i = Math.floor((k - 1) / 2), face = (k - 1) % 2 === 1
    if (k < 1) d.cam([2.4, 4.2, 9], [2.4, 2.9, -8], 50)
    else { const x = -2.4 + Math.min(3, i) * 3.2; if (face) d.cam([x + 0.4, 4.6, -1.8], [x, 4.45, -8], 40); else d.cam([x + 0.8, 4.0, 4.5], [x, 2.7, -8], 44) }
    d.done()
  },
}
