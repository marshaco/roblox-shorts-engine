// Miniature soldiers: plastic toy figures in their country's colour (Colin, 2026-12-11: "miniature and the colour of
// their territory, not real people"). A Classic R6 rig at 0.55 scale, one glossy plastic colour head to toe, a round
// helmet, no face. stage(), armyOf(), walkTo, hold and gestures work as for any character.
import { T } from './core.js'
import { Classic } from './classic.js'

export function mini(color, { name, seed = 1, scale = 0.55, helmet = true, lighten = 0 } = {}) {
  const col = new T.Color(color).lerp(new T.Color('#ffffff'), lighten).getStyle()
  const c = Classic({ name, rig: 'r6', skin: color, top: { kind: 'tee', color }, pants: { kind: 'plain', color, shoes: color, sole: color }, hair: { style: 'none' }, scale, seed })
  if (helmet) c.wear('army', color)
  const plastic = new T.MeshPhysicalMaterial({ color: col, roughness: 0.34, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.18 })
  c.root.traverse((o) => { if (o.isMesh) { o.material = plastic; o.castShadow = true; o.receiveShadow = true } })
  c.isMini = true
  return c
}
export const minis = (n, color, { prefix = 'mini', seed = 900, ...o } = {}) => Array.from({ length: n }, (_, i) => mini(color, { name: `${prefix}${i}`, seed: seed + i, ...o }))
