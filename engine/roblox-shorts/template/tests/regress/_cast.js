// Shared cast for the regression scenes (the same people as the episodes, so scale and proportions match).
import { Classic } from '../../lib/blocky/index.js'
export function cast(scene) {
  const C = (o) => { const c = Classic(o); scene.add(c.root); return c }
  const me = () => C({ name: 'me', skin: '#e2bb98', top: { kind: 'hoodie', color: '#e0a43a' }, pants: { kind: 'jeans' }, hair: { style: 'spiky_up', color: '#3a2618' }, seed: 401 })
  const cop = () => { const c = C({ name: 'cop', skin: '#b98b68', top: { kind: 'uniform', color: '#1f3a6b' }, pants: { kind: 'plain', color: '#16213a' }, hair: { style: 'none' }, seed: 405 }); c.wear('cap', '#16213a'); c.wear('badge'); return c }
  const gramps = () => { const c = C({ name: 'gramps', skin: '#e0b58f', top: { kind: 'cardigan', color: '#7a8a6a' }, pants: { kind: 'plain', color: '#5a5048' }, hair: { style: 'none' }, seed: 501 }); c.wear?.('moustache', '#d8d8d8'); return c }
  const dale = () => { const c = C({ name: 'dale', skin: '#c99a76', top: { kind: 'tee', color: '#5a8f4e' }, pants: { kind: 'plain', color: '#4a4f5a' }, hair: { style: 'none' }, seed: 402 }); c.wear('cap', '#b8322c'); return c }
  return { me, cop, gramps, dale }
}
