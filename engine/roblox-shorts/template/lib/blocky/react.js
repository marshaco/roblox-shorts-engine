// Expressions: twelve named feelings (plus a few extras) a director asks for, each a face from the Classic set and a small
// body accent. react() in stage.js plays one with anticipation (a short beat before), a hold, and an eased return.
//
//   EXPR.confused -> { face: 'oh', accent: { head: [0, 0, 12] } }
//
// The faces were chosen by eye on the expression sheet (tests/regress/expressions). Keep accents small: the face carries
// the joke; the body only supports it.
export const EXPR = {
  neutral:      { face: 'neutral' },
  happy:        { face: 'happy',      accent: { head: [-4, 0, 0] } },
  excited:      { face: 'grin',       accent: { armL: [30, 30], armR: [30, 30], elbowL: 50, elbowR: 50, head: [-8, 0, 0] } },
  confused:     { face: 'oh',         accent: { head: [0, 0, 13], torso: [0, 0, -3] } },
  disappointed: { face: 'frown',      accent: { head: [14, 0, 0], torso: [7, 0, 0] } },
  suspicious:   { face: 'squint',     accent: { head: [4, 0, -6], torso: [5, 0, 0] } },
  annoyed:      { face: 'bored',      self: true, accent: { armL: [34, -18], elbowL: [78, -42], armR: [34, -18], elbowR: [78, -42], head: [-3, 0, 0] } },   // arms folded
  angry:        { face: 'angry',      accent: { torso: [6, 0, 0], armL: [8, 18], armR: [8, 18], elbowL: 30, elbowR: 30 } },
  frightened:   { face: 'scared',     accent: { torso: [-8, 0, 0], armL: [70, 20], armR: [70, 20], elbowL: 70, elbowR: 70 } },
  shocked:      { face: 'shock',      accent: { torso: [-7, 0, 0], head: [-6, 0, 0], armL: [14, 28], armR: [14, 28] } },
  embarrassed:  { face: 'shy',        blush: true, accent: { head: [12, 0, 4], armR: [150, 22], elbowR: 110 } },   // a hand to the back of the head
  smug:         { face: 'smirk',      accent: { head: [-7, 0, -4], torso: [-3, 0, 0] } },
  sad:          { face: 'sad',        accent: { head: [12, 0, 0], torso: [6, 0, 0] } },
  worried:      { face: 'worried' },
  determined:   { face: 'determined', accent: { head: [-3, 0, 0] } },
  stare:        { face: 'stare' },
  smile:        { face: 'smile' },
  laughing:     { face: 'laugh',      accent: { head: [-10, 0, 0], torso: [-5, 0, 0] } },
  sleepy:       { face: 'sleep' },
}
export const EXPR_NAMES = Object.keys(EXPR)
export const exprOf = (name) => EXPR[name] ?? { face: name }   // a raw Classic face name still works
