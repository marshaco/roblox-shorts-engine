// A block of people who move together: rows x cols, a spacing, a heading. Built on stage(): each member is an actor and
// every march is a walkTo for each of them to the formation spot round the new centre, all starting together.
//
//   const army = S.army ? ... : armyOf(S, members, { at: [x, z], yaw: 0, cols: 3, gap: 2.6 })
//   army.march([x, z], { at: 'b5.next#1', speed: 5 })    army.halt(yaw, { at })    army.leader  army.members
import { RIG } from './catalog.js'

const D = (deg) => (deg * Math.PI) / 180
export function armyOf(S, chars, { at, yaw = 0, cols = 3, gap = 2.6, rowGap = 2.8 } = {}) {
  const n = chars.length, rows = Math.ceil(n / cols)
  // slot k: column c (left to right across the heading), row r (front to back)
  const slot = (k) => { const c = k % cols, r = Math.floor(k / cols); return [(c - (cols - 1) / 2) * gap, -(r - (rows - 1) / 2) * rowGap] }
  const spot = (centre, y, k) => { const [sx, fz] = slot(k), cs = Math.cos(y), sn = Math.sin(y); return [centre[0] + sx * cs + fz * Math.sin(y), centre[1] - sx * sn + fz * cs] }
  const yr = D(yaw)
  const members = chars.map((c, k) => S.actor(c, { at: spot(at, yr, k), yaw }))
  let centre = at, heading = yr
  const army = {
    members, leader: members[Math.floor(cols / 2)],
    /** Everyone walks to their own spot round the new centre (formation turned to face the direction of travel). */
    march(to, { at: when, speed = RIG.walk, face } = {}) {
      const h = face != null ? D(face) : Math.atan2(to[0] - centre[0], to[1] - centre[1])
      members.forEach((A, k) => { if (when != null) A.at(when); A.walkTo(spot(to, h, k), { speed, stopYaw: h * 180 / Math.PI }) })
      centre = to; heading = h; return army
    },
    /** Everyone turns to a heading (degrees) where they stand. */
    face(deg, { at: when } = {}) { members.forEach((A) => { if (when != null) A.at(when); A.turnTo(deg) }); heading = D(deg); return army },
    centre: () => centre, heading: () => heading, spot: (k) => spot(centre, heading, k),
    each(f) { members.forEach(f); return army },
  }
  return army
}
